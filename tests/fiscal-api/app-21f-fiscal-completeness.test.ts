import 'reflect-metadata';
import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AppModule } from '../../apps/api/src/app.module';
import { configureApp } from '../../apps/api/src/main';
import { PRISMA_CLIENT } from '../../apps/api/src/database/tokens';
import { FISCAL_CLOCK } from '../../apps/api/src/application/fiscal/tokens';
import { createAuthenticatedUserSession, getTestPrismaClient, cleanDatabase } from '../api/setup';
import { uuidFor } from '../tax-engine/helpers';

const prisma = getTestPrismaClient();

async function buildApp(today: string): Promise<INestApplication> {
  const moduleFixture = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(PRISMA_CLIENT)
    .useValue(prisma)
    .overrideProvider(FISCAL_CLOCK)
    .useValue({ today: () => today })
    .compile();
  const app = moduleFixture.createNestApplication();
  configureApp(app);
  await app.init();
  return app;
}

describe('API Integration: APP-21F Fiscal Completeness & Manual Override Management', () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await buildApp('2026-11-16');
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await cleanDatabase();
  });

  async function createSession(userId: string): Promise<string> {
    const existing = await prisma.user.findUnique({ where: { id: userId } });
    if (!existing) {
      await prisma.user.create({
        data: {
          id: userId,
          email: `${userId}@atlas.dev`,
          name: 'Fiscal User',
          passwordHash: '$argon2id$v=19$m=65536,t=3,p=4$dummy$abcdefghijklmnopqrstuvwxyz0123456789',
        },
      });
    }
    const { token } = await createAuthenticatedUserSession(userId);
    return token;
  }

  it('1. Rejects unauthenticated requests with 401 Unauthorized', async () => {
    const assetId = uuidFor('asset-unauth');
    const res = await request(app.getHttpServer()).put(
      `/api/v1/fiscal/assets/${assetId}/fiscal-identities/ISSUER`,
    ).send({
      taxId: '33000167000101',
      legalName: 'Petrobras Override',
    });
    expect(res.status).toBe(401);
  });

  it('2. Rejects invalid CNPJ check digits with 400 Bad Request', async () => {
    const userId = uuidFor('user-override-inv');
    const token = await createSession(userId);
    const assetId = uuidFor('asset-inv');

    await prisma.asset.create({
      data: {
        id: assetId,
        ticker: 'INV4',
        name: 'Invalid Asset',
        type: 'EQUITY',
        currency: 'BRL',
        exchange: 'B3',
      },
    });

    const res = await request(app.getHttpServer())
      .put(`/api/v1/fiscal/assets/${assetId}/fiscal-identities/ISSUER`)
      .set('Authorization', `Bearer ${token}`)
      .send({
        taxId: '11111111111111', // Invalid repeated digit / invalid modulo 11
        legalName: 'Empresa Invalida',
      });

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('Bad Request');
  });

  it('3. Creates confirmed user override for an asset and lists it', async () => {
    const userId = uuidFor('user-override-valid');
    const token = await createSession(userId);
    const assetId = uuidFor('asset-valid');

    await prisma.asset.create({
      data: {
        id: assetId,
        ticker: 'VAL4',
        name: 'Valid Asset',
        type: 'EQUITY',
        currency: 'BRL',
        exchange: 'B3',
      },
    });

    const validCnpj = '33000167000101'; // Valid Petrobras Modulo 11
    const res = await request(app.getHttpServer())
      .put(`/api/v1/fiscal/assets/${assetId}/fiscal-identities/ISSUER`)
      .set('Authorization', `Bearer ${token}`)
      .send({
        taxId: validCnpj,
        legalName: 'Petróleo Brasileiro S.A. Corrigido',
        isConfirmed: true,
      });

    expect(res.status).toBe(200);
    expect(res.body.data.taxId).toBe(validCnpj);
    expect(res.body.data.legalName).toBe('Petróleo Brasileiro S.A. Corrigido');
    expect(res.body.data.source).toBe('USER_ENTERED');
    expect(res.body.data.isConfirmed).toBe(true);

    // List identities for User A
    const listRes = await request(app.getHttpServer())
      .get(`/api/v1/fiscal/assets/${assetId}/fiscal-identities`)
      .set('Authorization', `Bearer ${token}`);

    expect(listRes.status).toBe(200);
    expect(listRes.body.data).toHaveLength(1);
    expect(listRes.body.data[0].source).toBe('USER_ENTERED');
  });

  it('4. Enforces Tenant Isolation: User B does NOT see User A override', async () => {
    const userAId = uuidFor('user-iso-a');
    const userBId = uuidFor('user-iso-b');
    const tokenA = await createSession(userAId);
    const tokenB = await createSession(userBId);
    const assetId = uuidFor('asset-iso');

    await prisma.asset.create({
      data: {
        id: assetId,
        ticker: 'ISO4',
        name: 'Isolated Asset',
        type: 'EQUITY',
        currency: 'BRL',
        exchange: 'B3',
      },
    });

    // User A creates override
    await request(app.getHttpServer())
      .put(`/api/v1/fiscal/assets/${assetId}/fiscal-identities/ISSUER`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        taxId: '33000167000101',
        legalName: 'Override User A',
      });

    // User B lists identities
    const listResB = await request(app.getHttpServer())
      .get(`/api/v1/fiscal/assets/${assetId}/fiscal-identities`)
      .set('Authorization', `Bearer ${tokenB}`);

    expect(listResB.status).toBe(200);
    // User B has no override and asset has no canonical row in DB
    expect(listResB.body.data).toHaveLength(0);
  });

  it('5. Canonical Protection & Revocation: Revoking override leaves canonical intact', async () => {
    const userId = uuidFor('user-revoke');
    const token = await createSession(userId);
    const assetId = uuidFor('asset-fii-revoke');

    await prisma.asset.create({
      data: {
        id: assetId,
        ticker: 'HGLG11',
        name: 'CSHG Logística',
        type: 'REAL_ESTATE_FUND',
        currency: 'BRL',
        exchange: 'B3',
      },
    });

    // 1. Seed canonical record
    const canonicalCnpj = '11728688000147'; // Valid HGLG11 Modulo 11
    await prisma.assetFiscalProfileRecord.create({
      data: {
        id: uuidFor('prof-canon'),
        assetId,
        entityRole: 'FUND',
        taxId: canonicalCnpj,
        legalName: 'Canonical Fund Name',
        source: 'CANONICAL_INTERNAL',
        isConfirmed: true,
      },
    });

    // 2. User creates an override for FUND
    const overrideCnpj = '61809182000130'; // Valid CSHG Modulo 11
    await request(app.getHttpServer())
      .put(`/api/v1/fiscal/assets/${assetId}/fiscal-identities/FUND`)
      .set('Authorization', `Bearer ${token}`)
      .send({
        taxId: overrideCnpj,
        legalName: 'Override User Fund Name',
        isConfirmed: true,
      });

    // Verify user now has 2 records (canonical + user override)
    const listResBefore = await request(app.getHttpServer())
      .get(`/api/v1/fiscal/assets/${assetId}/fiscal-identities`)
      .set('Authorization', `Bearer ${token}`);
    expect(listResBefore.body.data).toHaveLength(2);

    // 3. User revokes their override
    const revokeRes = await request(app.getHttpServer())
      .post(`/api/v1/fiscal/assets/${assetId}/fiscal-identities/FUND/revoke`)
      .set('Authorization', `Bearer ${token}`);

    expect(revokeRes.status).toBe(200);
    expect(revokeRes.body.data.revoked).toBe(true);

    // 4. Verify canonical row still exists and is now the only one returned
    const listResAfter = await request(app.getHttpServer())
      .get(`/api/v1/fiscal/assets/${assetId}/fiscal-identities`)
      .set('Authorization', `Bearer ${token}`);
    expect(listResAfter.body.data).toHaveLength(1);
    expect(listResAfter.body.data[0].source).toBe('CANONICAL_INTERNAL');
    expect(listResAfter.body.data[0].taxId).toBe(canonicalCnpj);
  });
});
