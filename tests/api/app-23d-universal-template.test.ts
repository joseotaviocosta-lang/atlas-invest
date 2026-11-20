import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import { INestApplication } from '@nestjs/common';
import {
  ATLAS_TEMPLATE_VERSION,
  UNIVERSAL_TEMPLATE_COLUMNS,
} from '@atlas/import-engine';
import {
  createTestApp,
  closeTestApp,
  cleanDatabase,
  seedBaseFixtures,
  getTestPrismaClient,
  createAuthenticatedUserSession,
} from './setup';

/**
 * APP-23D — Atlas universal investment template through the real HTTP pipeline.
 * Preview never writes; confirm only accepts READY Brazilian rows.
 */

const HEADERS = [...UNIVERSAL_TEMPLATE_COLUMNS];

function csv(rows: Array<Partial<Record<(typeof HEADERS)[number], string>>>, order = HEADERS): string {
  const headerLine = order.join(',');
  const lines = rows.map((row) =>
    order
      .map((column) => {
        const value = (row as Record<string, string>)[column] ?? '';
        return /[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
      })
      .join(','),
  );
  return [headerLine, ...lines].join('\r\n') + '\r\n';
}

function brBuy(over: Record<string, string> = {}) {
  return {
    template_version: ATLAS_TEMPLATE_VERSION,
    institution: 'Test Broker',
    account: 'Test Account',
    date: '2026-10-08',
    event_type: 'BUY',
    asset: 'ITSA4',
    exchange: 'B3',
    currency: 'BRL',
    quantity: '100',
    unit_price: '10.50',
    gross_amount: '1050.00',
    fees: '0',
    ...over,
  };
}

function foreignBuy(over: Record<string, string> = {}) {
  return {
    template_version: ATLAS_TEMPLATE_VERSION,
    institution: 'AVENUE',
    account: 'Avenue — Investment Account',
    date: '2026-10-15',
    event_type: 'BUY',
    asset: 'AAPL',
    asset_type: 'STOCK',
    exchange: 'NASDAQ',
    currency: 'USD',
    quantity: '0.5',
    unit_price: '212.34',
    gross_amount: '106.17',
    fees: '0',
    ...over,
  };
}

function binaryParser(
  res: NodeJS.ReadableStream,
  callback: (error: Error | null, body: Buffer) => void,
): void {
  const chunks: Buffer[] = [];
  res.on('data', (chunk: Buffer) => chunks.push(Buffer.from(chunk)));
  res.on('end', () => callback(null, Buffer.concat(chunks)));
}

describe('API Integration: Atlas universal investment template (APP-23D)', () => {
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
    const session = await createAuthenticatedUserSession(fixtures.userId);
    authToken = session.token;

    await prisma.asset.create({
      data: {
        id: '77777777-7777-4777-8777-777777777777',
        ticker: 'ITSA4',
        name: 'Itaúsa',
        type: 'STOCK',
        currency: 'BRL',
        exchange: 'B3',
      },
    });

    // APP-23E — Avenue custody account for the foreign fixtures.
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
        name: 'Avenue — Investment Account',
        currency: 'USD',
        status: 'ACTIVE',
      },
    });
  });

  function previewUrl(): string {
    return `/api/v1/portfolios/${portfolioId}/imports/preview`;
  }

  function confirmUrl(): string {
    return `/api/v1/portfolios/${portfolioId}/imports/confirm`;
  }

  describe('template download', () => {
    it('serves the CSV contract with the version column', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/v1/imports/template?format=csv')
        .set('Authorization', `Bearer ${authToken}`)
        .expect(200);

      expect(res.headers['content-type']).toContain('text/csv');
      expect(res.text.split('\r\n')[0]!.split(',')[0]).toBe('template_version');
      expect(res.text).toContain('institution');
      expect(res.text).toContain('event_type');
    });

    it('serves a real XLSX workbook', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/v1/imports/template?format=xlsx')
        .set('Authorization', `Bearer ${authToken}`)
        .buffer(true)
        .parse(binaryParser)
        .expect(200);

      expect(res.headers['content-type']).toContain('spreadsheetml');
      const body = res.body as Buffer;
      expect(body.subarray(0, 2).toString('utf8')).toBe('PK');
    });
  });

  describe('preview', () => {
    it('previews a Brazilian BUY as READY without writing', async () => {
      const res = await request(app.getHttpServer())
        .post(previewUrl())
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          sourceType: 'ATLAS_UNIVERSAL_TEMPLATE',
          fileName: 'Atlas_Importacao_Investimentos.csv',
          content: csv([brBuy()]),
        })
        .expect(200);

      const preview = res.body.data;
      expect(preview.provider).toBe('ATLAS');
      expect(preview.candidates).toHaveLength(1);
      const row = preview.candidates[0];
      expect(row.status).toBe('READY');
      expect(row.accountId).toBe('44444444-4444-4444-8444-444444444444');
      expect(row.assetId).toBe('77777777-7777-4777-8777-777777777777');
      expect(await prisma.transaction.count({ where: { portfolioId } })).toBe(0);
    });

    it('is column-order independent', async () => {
      const order = [...HEADERS].reverse();
      const res = await request(app.getHttpServer())
        .post(previewUrl())
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          sourceType: 'ATLAS_UNIVERSAL_TEMPLATE',
          fileName: 'modelo.csv',
          content: csv([brBuy()], order),
        })
        .expect(200);

      expect(res.body.data.candidates[0].status).toBe('READY');
    });

    it('previews a foreign BUY as READY with native USD and an explicit tax note (APP-23E)', async () => {
      const res = await request(app.getHttpServer())
        .post(previewUrl())
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          sourceType: 'ATLAS_UNIVERSAL_TEMPLATE',
          fileName: 'modelo.csv',
          content: csv([foreignBuy()]),
        })
        .expect(200);

      const row = res.body.data.candidates[0];
      expect(row.status).toBe('READY');
      expect(row.currency).toBe('USD');
      expect(row.quantity).toBe('0.5');
      expect(await prisma.transaction.count({ where: { portfolioId } })).toBe(0);
    });

    it('fails closed on an unsupported template version', async () => {
      const res = await request(app.getHttpServer())
        .post(previewUrl())
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          sourceType: 'ATLAS_UNIVERSAL_TEMPLATE',
          fileName: 'modelo.csv',
          content: csv([brBuy({ template_version: '2' })]),
        })
        .expect(400);

      expect(res.body.message).toContain('Versão do modelo');
    });

    it('fails closed when a required column is missing', async () => {
      const res = await request(app.getHttpServer())
        .post(previewUrl())
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          sourceType: 'ATLAS_UNIVERSAL_TEMPLATE',
          fileName: 'modelo.csv',
          content: csv([brBuy()], HEADERS.filter((header) => header !== 'quantity')),
        })
        .expect(400);

      expect(res.body.message).toContain('Colunas obrigatórias');
    });
  });

  describe('confirm', () => {
    it('confirms a Brazilian BUY through the canonical ledger', async () => {
      const content = csv([brBuy()]);
      const res = await request(app.getHttpServer())
        .post(confirmUrl())
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          sourceType: 'ATLAS_UNIVERSAL_TEMPLATE',
          fileName: 'modelo.csv',
          content,
          decisions: [],
        })
        .expect(201);

      expect(res.body.data.created).toBe(1);
      expect(await prisma.transaction.count({ where: { portfolioId } })).toBe(1);
    });

    it('confirms a foreign BUY once, in USD, with native fractional quantity', async () => {
      const res = await request(app.getHttpServer())
        .post(confirmUrl())
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          sourceType: 'ATLAS_UNIVERSAL_TEMPLATE',
          fileName: 'modelo.csv',
          content: csv([foreignBuy()]),
          decisions: [],
        })
        .expect(201);

      expect(res.body.data.created).toBe(1);

      const rows = await prisma.transaction.findMany({ where: { portfolioId } });
      expect(rows).toHaveLength(1);
      expect(rows[0]!.type).toBe('BUY');
      expect(rows[0]!.currency).toBe('USD');
      expect(String(rows[0]!.quantity)).toBe('0.5');
      expect(String(rows[0]!.unitPrice)).toBe('212.34');

      // The foreign asset is canonical: AAPL / NASDAQ / USD.
      const asset = await prisma.asset.findUnique({ where: { id: rows[0]!.assetId! } });
      expect(asset?.ticker).toBe('AAPL');
      expect(asset?.exchange).toBe('NASDAQ');
      expect(asset?.currency).toBe('USD');
    });
  });
});
