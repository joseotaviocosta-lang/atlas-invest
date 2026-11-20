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
 * APP-23G — cash movement persistence with derived balances.
 * Cash is an event in the native currency, never a fake security, and balances
 * are derived per account+currency (no cross-currency sum).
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

function cashRow(over: Record<string, string> = {}) {
  return {
    template_version: ATLAS_TEMPLATE_VERSION,
    institution: 'AVENUE',
    account: 'Avenue - Investment Account',
    date: '2026-10-21',
    event_type: 'DEPOSIT',
    asset: '',
    asset_type: '',
    exchange: '',
    currency: 'USD',
    quantity: '',
    unit_price: '',
    gross_amount: '1000.00',
    fees: '',
    withholding: '',
    withholding_kind: '',
    net_amount: '',
    external_id: '',
    description: '',
    source_reference: '',
    notes: '',
    ...over,
  };
}

function brlCashRow(over: Record<string, string> = {}) {
  return {
    ...cashRow(),
    institution: 'Test Broker',
    account: 'Test Account',
    currency: 'BRL',
    gross_amount: '500.00',
    date: '2026-10-22',
    ...over,
  };
}

describe('API Integration: foreign cash persistence (APP-23G)', () => {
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

  async function state(): Promise<{
    cashBalances: Array<{ accountId: string; currency: string; balance: string }>;
    cashTotalsByCurrency: Array<{ currency: string; balance: string }>;
    positions: unknown[];
  }> {
    const res = await request(app.getHttpServer())
      .get(`/api/v1/portfolios/${portfolioId}/state`)
      .set('Authorization', `Bearer ${authToken}`)
      .expect(200);
    return res.body.data;
  }

  it('persists a USD deposit as cash (no asset) and derives the balance', async () => {
    const receipt = await confirm(csv([cashRow()]));
    expect(receipt.body.data.created).toBe(1);

    const rows = await prisma.transaction.findMany({ where: { portfolioId } });
    expect(rows).toHaveLength(1);
    expect(rows[0]!.type).toBe('DEPOSIT');
    expect(rows[0]!.assetId).toBeNull();
    expect(rows[0]!.currency).toBe('USD');
    expect(String(rows[0]!.amount)).toBe('1000');

    const data = await state();
    expect(data.positions).toHaveLength(0);
    const usd = data.cashBalances.find(
      (balance) => balance.accountId === '99999999-9999-4999-8999-999999999999',
    );
    expect(usd?.currency).toBe('USD');
    expect(usd?.balance).toBe('1000');
  });

  it('withdrawals and fees reduce the derived cash balance', async () => {
    await confirm(
      csv([
        cashRow(),
        cashRow({ event_type: 'WITHDRAWAL', gross_amount: '200.00', date: '2026-10-22' }),
        cashRow({ event_type: 'FEE', gross_amount: '5.00', date: '2026-10-23' }),
      ]),
    );

    const data = await state();
    const usd = data.cashTotalsByCurrency.find((total) => total.currency === 'USD');
    expect(usd?.balance).toBe('795');
  });

  it('is idempotent on reimport (cash fingerprint)', async () => {
    const content = csv([cashRow()]);
    await confirm(content);
    const second = await confirm(content);
    expect(second.body.data.created).toBe(0);
    expect(await prisma.transaction.count({ where: { portfolioId } })).toBe(1);
  });

  it('keeps BRL and USD balances separate (no cross-currency sum)', async () => {
    await confirm(csv([cashRow()]));
    await confirm(csv([brlCashRow()]));

    const data = await state();
    const currencies = data.cashTotalsByCurrency.map((total) => total.currency).sort();
    expect(currencies).toEqual(['BRL', 'USD']);
    expect(data.cashTotalsByCurrency.find((total) => total.currency === 'BRL')?.balance).toBe('500');
    expect(data.cashTotalsByCurrency.find((total) => total.currency === 'USD')?.balance).toBe('1000');
  });

  it('does not change the Brazilian tax month', async () => {
    await confirm(csv([cashRow()]));

    const res = await request(app.getHttpServer())
      .get('/api/v1/fiscal/monthly/2026-10/liability')
      .set('Authorization', `Bearer ${authToken}`)
      .expect(200);
    const data = res.body.data;
    expect(data.taxDue).toEqual({ amount: '0', currency: 'BRL' });
    expect(
      data.categories.some(
        (category: { category: string }) =>
          category.category === 'UNKNOWN' || category.category === 'FOREIGN',
      ),
    ).toBe(false);
  });

  it('never turns cash into income or a security position', async () => {
    await confirm(csv([cashRow()]));
    const rows = await prisma.transaction.findMany({ where: { portfolioId } });
    expect(rows.every((row) => row.type === 'DEPOSIT')).toBe(true);
    expect(await prisma.asset.count()).toBe(0);
  });

  it('FX remains preview-only (no ledger write)', async () => {
    const receipt = await confirm(csv([cashRow({ event_type: 'FX', gross_amount: '5400.00' })]));
    expect(receipt.body.data.created).toBe(0);
    expect(await prisma.transaction.count({ where: { portfolioId } })).toBe(0);
  });
});
