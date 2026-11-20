import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import { INestApplication } from '@nestjs/common';
import { ATLAS_TEMPLATE_VERSION, UNIVERSAL_TEMPLATE_COLUMNS } from '@atlas/import-engine';
import {
  createTestApp,
  closeTestApp,
  cleanDatabase,
  seedBaseFixtures,
  getTestPrismaClient,
  createAuthenticatedUserSession,
} from './setup';

/**
 * APP-23E — foreign BUY/SELL persistence with a hard Brazilian-tax boundary.
 *
 * The ledger stores native USD and fractional quantities; the Brazilian monthly
 * liability stays byte-identical (no foreign category, no DST/6015 effect).
 */

const HEADERS = [...UNIVERSAL_TEMPLATE_COLUMNS];

function csv(rows: Array<Partial<Record<(typeof HEADERS)[number], string>>>): string {
  const lines = rows.map((row) =>
    HEADERS.map((column) => {
      const value = (row as Record<string, string>)[column] ?? '';
      return /[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
    }).join(','),
  );
  return [HEADERS.join(','), ...lines].join('\r\n') + '\r\n';
}

function foreignRow(over: Record<string, string> = {}) {
  return {
    template_version: ATLAS_TEMPLATE_VERSION,
    institution: 'AVENUE',
    account: 'Avenue - Investment Account',
    date: '2026-10-15',
    event_type: 'BUY',
    asset: 'AAPL',
    asset_type: 'STOCK',
    exchange: 'NASDAQ',
    currency: 'USD',
    quantity: '1.5',
    unit_price: '100.00',
    gross_amount: '150.00',
    fees: '0',
    external_id: 'aapl-buy-1',
    ...over,
  };
}

describe('API Integration: foreign investment persistence (APP-23E)', () => {
  let app: INestApplication;
  let portfolioId: string;
  let authToken: string;
  const prisma = getTestPrismaClient();

  beforeAll(async () => {
    app = await createTestApp();
  });

  afterAll(async () => {
    await closeTestApp();
  });

  beforeEach(async () => {
    await cleanDatabase();
    const fixtures = await seedBaseFixtures();
    portfolioId = fixtures.portfolioId;
    authToken = (await createAuthenticatedUserSession(fixtures.userId)).token;

    // Brazilian asset (already canonical).
    await prisma.asset.create({
      data: {
        id: '77777777-7777-4777-8777-777777777777',
        ticker: 'ITSA4',
        name: 'Itaúsa',
        type: 'STOCK',
        currency: 'BRL',
        exchange: 'BVMF',
      },
    });

    // Avenue custody (USD).
    const avenue = await prisma.institution.create({
      data: {
        id: '88888888-8888-4888-8888-888888888888',
        name: 'Avenue',
        type: 'BROKER',
        country: 'US',
      },
    });
    await prisma.account.create({
      data: {
        id: '99999999-9999-4999-8999-999999999999',
        portfolioId,
        institutionId: avenue.id,
        name: 'Avenue - Investment Account',
        currency: 'USD',
        status: 'ACTIVE',
      },
    });
  });

  function confirmUrl(): string {
    return `/api/v1/portfolios/${portfolioId}/imports/confirm`;
  }

  async function confirm(content: string) {
    return request(app.getHttpServer())
      .post(confirmUrl())
      .set('Authorization', `Bearer ${authToken}`)
      .send({
        sourceType: 'ATLAS_UNIVERSAL_TEMPLATE',
        fileName: 'modelo.csv',
        content,
        decisions: [],
      })
      .expect(201);
  }

  it('persists a fractional foreign BUY in USD and exposes the position', async () => {
    const res = await confirm(csv([foreignRow()]));
    expect(res.body.data.created).toBe(1);

    const tx = (await prisma.transaction.findMany({ where: { portfolioId } }))[0]!;
    expect(tx.type).toBe('BUY');
    expect(tx.currency).toBe('USD');
    expect(String(tx.quantity)).toBe('1.5');
    expect(String(tx.unitPrice)).toBe('100');
    expect(tx.accountId).toBe('99999999-9999-4999-8999-999999999999');

    const aapl = await prisma.asset.findFirstOrThrow({ where: { ticker: 'AAPL' } });
    const positions = await request(app.getHttpServer())
      .get(`/api/v1/portfolios/${portfolioId}/positions`)
      .set('Authorization', `Bearer ${authToken}`)
      .expect(200);

    const parsed = positions.body.data as {
      positions?: Array<{ assetId: string; quantity: string; currency?: string }>;
      assets?: Array<{ assetId: string; quantity: string; currency?: string }>;
    };
    const list = parsed.positions ?? parsed.assets ?? [];
    const aaplPosition = list.find((entry) => entry.assetId === aapl.id);
    expect(aaplPosition).toBeDefined();
    expect(aaplPosition!.quantity).toBe('1.5');
    expect(aaplPosition!.currency).toBe('USD');
  });

  it('replays a foreign SELL with native USD cost (no BRL conversion)', async () => {
    await confirm(
      csv([
        foreignRow({ external_id: 'f-buy' }),
        foreignRow({
          date: '2026-10-20',
          event_type: 'SELL',
          quantity: '0.5',
          unit_price: '120.00',
          gross_amount: '60.00',
          external_id: 'f-sell',
        }),
      ]),
    );

    const rows = await prisma.transaction.findMany({ where: { portfolioId } });
    expect(rows).toHaveLength(2);
    expect(rows.every((row) => row.currency === 'USD')).toBe(true);

    const aapl = await prisma.asset.findFirstOrThrow({ where: { ticker: 'AAPL' } });
    const state = await request(app.getHttpServer())
      .get(`/api/v1/portfolios/${portfolioId}/state`)
      .set('Authorization', `Bearer ${authToken}`)
      .expect(200);

    const body = JSON.stringify(state.body);
    expect(body).toContain(aapl.id);
    // Remaining quantity 1.5 - 0.5 = 1.0, never converted to BRL.
    expect(body).toContain('USD');
  });

  it('is idempotent on reimport (same template twice)', async () => {
    const content = csv([foreignRow()]);
    await confirm(content);
    const second = await confirm(content);

    expect(second.body.data.created).toBe(0);
    expect(await prisma.transaction.count({ where: { portfolioId } })).toBe(1);
  });

  it('keeps the Brazilian monthly liability untouched by the foreign trade', async () => {
    await confirm(csv([foreignRow()]));

    const res = await request(app.getHttpServer())
      .get('/api/v1/fiscal/monthly/2026-10/liability')
      .set('Authorization', `Bearer ${authToken}`)
      .expect(200);

    const data = res.body.data;
    const categories = data.categories.map((category: { category: string }) => category.category);
    expect(categories).not.toContain('UNKNOWN');
    expect(categories).not.toContain('FOREIGN');
    expect(categories.every((category: string) => category === 'FII' || category === 'BRAZILIAN_EQUITY')).toBe(true);
    expect(data.taxDue).toEqual({ amount: '0', currency: 'BRL' });
    expect(data.dataQuality.issues).toEqual([]);
  });

  it('creates the foreign asset with canonical identity and no duplicate by account', async () => {
    await confirm(csv([foreignRow()]));
    const asset = await prisma.asset.findFirst({ where: { ticker: 'AAPL' } });
    expect(asset).not.toBeNull();
    expect(asset!.exchange).toBe('NASDAQ');
    expect(asset!.currency).toBe('USD');
    expect(await prisma.asset.count({ where: { ticker: 'AAPL' } })).toBe(1);
  });
});
