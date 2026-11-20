import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import { INestApplication } from '@nestjs/common';
import { ATLAS_TEMPLATE_VERSION, UNIVERSAL_TEMPLATE_COLUMNS } from '@atlas/import-engine';
import { Money } from '@atlas/domain';
import {
  createTestApp,
  closeTestApp,
  cleanDatabase,
  seedBaseFixtures,
  getTestPrismaClient,
  createAuthenticatedUserSession,
} from './setup';

/**
 * APP-23F — foreign dividend persistence with gross/withholding/net fidelity.
 * Withholding lives in the generic `taxes` column; it is never IRRF, never
 * dropped, and never converted to BRL.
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

function dividendRow(over: Record<string, string> = {}) {
  return {
    template_version: ATLAS_TEMPLATE_VERSION,
    institution: 'AVENUE',
    account: 'Avenue - Investment Account',
    date: '2026-10-20',
    event_type: 'DIVIDEND',
    asset: 'AAPL',
    asset_type: 'STOCK',
    exchange: 'NASDAQ',
    currency: 'USD',
    quantity: '',
    unit_price: '',
    gross_amount: '10.00',
    fees: '',
    withholding: '3.00',
    withholding_kind: 'FOREIGN_WITHHOLDING',
    net_amount: '7.00',
    external_id: 'aapl-div-1',
    description: 'Dividendo exemplo',
    source_reference: 'extrato sintético',
    ...over,
  };
}

describe('API Integration: foreign income persistence (APP-23F)', () => {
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

  it('persists gross, foreign withholding and the exact net in USD', async () => {
    const res = await confirm(csv([dividendRow()]));
    expect(res.body.data.created).toBe(1);

    const tx = (await prisma.transaction.findMany({ where: { portfolioId } }))[0]!;
    expect(tx.type).toBe('DIVIDEND');
    expect(tx.currency).toBe('USD');
    expect(String(tx.amount)).toBe('10');
    expect(String(tx.taxes)).toBe('3');

    // Net is exact decimal (no float): 10 - 3 = 7.
    const net = Money.from(String(tx.amount), 'USD').subtract(
      Money.from(String(tx.taxes), 'USD'),
    );
    expect(net.amount).toBe('7');
  });

  it('reads the persisted income back through the API', async () => {
    await confirm(csv([dividendRow()]));

    const res = await request(app.getHttpServer())
      .get(`/api/v1/portfolios/${portfolioId}/transactions?type=DIVIDEND`)
      .set('Authorization', `Bearer ${authToken}`)
      .expect(200);

    const item = res.body.data[0];
    expect(item.type).toBe('DIVIDEND');
    expect(item.currency).toBe('USD');
    expect(item.amount.amount).toBe('10');
    expect(item.taxes.amount).toBe('3');
  });

  it('is idempotent on reimport', async () => {
    const content = csv([dividendRow()]);
    await confirm(content);
    const second = await confirm(content);
    expect(second.body.data.created).toBe(0);
    expect(await prisma.transaction.count({ where: { portfolioId } })).toBe(1);
  });

  it('distinguishes a missing withholding from a known zero', async () => {
    const first = await confirm(csv([dividendRow({ gross_amount: '10.00', withholding: '', withholding_kind: '', net_amount: '' })]));
    const second = await confirm(
      csv([
        dividendRow({
          date: '2026-10-21',
          gross_amount: '5.00',
          withholding: '0',
          net_amount: '5.00',
          external_id: 'aapl-div-zero',
        }),
      ]),
    );

    expect(first.body.data.created).toBe(1);
    expect(second.body.data.failed).toEqual([]);
    expect(second.body.data.created).toBe(1);
    const rows = await prisma.transaction.findMany({ where: { portfolioId } });
    expect(rows).toHaveLength(2);
    const missing = rows.find((row) => String(row.amount) === '10')!;
    const zero = rows.find((row) => String(row.amount) === '5')!;
    expect(missing.taxes).toBeNull();
    expect(String(zero.taxes)).toBe('0');
  });

  it('does not write an inconsistent dividend (net mismatch)', async () => {
    await confirm(csv([dividendRow({ net_amount: '6.00' })]));
    expect(await prisma.transaction.count({ where: { portfolioId } })).toBe(0);
  });

  it('does not alter positions, cost basis or the Brazilian month', async () => {
    await confirm(csv([dividendRow()]));

    const positions = await request(app.getHttpServer())
      .get(`/api/v1/portfolios/${portfolioId}/positions`)
      .set('Authorization', `Bearer ${authToken}`)
      .expect(200);
    const list = positions.body.data.positions ?? positions.body.data.assets ?? [];
    expect(list).toHaveLength(0);

    const fiscal = await request(app.getHttpServer())
      .get('/api/v1/fiscal/monthly/2026-10/liability')
      .set('Authorization', `Bearer ${authToken}`)
      .expect(200);
    const data = fiscal.body.data;
    expect(data.taxDue).toEqual({ amount: '0', currency: 'BRL' });
    expect(
      data.categories.some(
        (category: { category: string }) =>
          category.category === 'UNKNOWN' || category.category === 'FOREIGN',
      ),
    ).toBe(false);
  });
});
