import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import {
  AssetFiscalProfileRepository,
  RegulatoryFiscalSeedService,
} from '@atlas/database';
import {
  AssetFiscalIdentity,
  resolveEffectiveFiscalIdentity,
} from '@atlas/domain';
import { getTestPrismaClient } from './setup';
import { randomUUID } from 'crypto';

describe('Asset Fiscal Profile Repository & Regulatory Seeding (APP-21C Integration)', () => {
  const prisma = getTestPrismaClient();
  const repo = new AssetFiscalProfileRepository(prisma);
  const seedService = new RegulatoryFiscalSeedService(prisma, repo);

  const testAssetId = randomUUID();
  const testUserId = randomUUID();
  const testOtherUserId = randomUUID();

  beforeAll(async () => {
    // Create test user
    await prisma.user.create({
      data: {
        id: testUserId,
        email: `test-fiscal-${Date.now()}@example.com`,
        name: 'Test User Fiscal',
        passwordHash: 'dummyhash1234567890',
      },
    });

    await prisma.user.create({
      data: {
        id: testOtherUserId,
        email: `test-other-${Date.now()}@example.com`,
        name: 'Other User Fiscal',
        passwordHash: 'dummyhash1234567890',
      },
    });

    // Create test asset
    await prisma.asset.create({
      data: {
        id: testAssetId,
        ticker: `TEST${Math.floor(Math.random() * 9000 + 1000)}`,
        name: 'Test Asset for Fiscal Identity',
        type: 'STOCK',
        currency: 'BRL',
        exchange: 'B3',
      },
    });
  });

  afterAll(async () => {
    await prisma.assetFiscalProfileRecord.deleteMany({
      where: { assetId: testAssetId },
    });
    await prisma.asset.deleteMany({ where: { id: testAssetId } });
    await prisma.user.deleteMany({ where: { id: { in: [testUserId, testOtherUserId] } } });
  });

  it('1. upserts and retrieves canonical fiscal profile successfully', async () => {
    const created = await repo.upsert({
      assetId: testAssetId,
      entityRole: 'ISSUER',
      taxId: '33.000.167/0001-01',
      legalName: 'PETROLEO BRASILEIRO S.A. PETROBRAS',
      source: 'CANONICAL_INTERNAL',
      sourceReference: 'CVM_IPE',
      isConfirmed: true,
    });

    expect(created.assetId).toBe(testAssetId);
    expect(created.taxId).toBe('33000167000101');
    expect(created.entityRole).toBe('ISSUER');
    expect(created.source).toBe('CANONICAL_INTERNAL');

    const retrieved = await repo.findByAssetId(testAssetId);
    expect(retrieved.length).toBeGreaterThanOrEqual(1);
    expect(retrieved.some((i) => i.taxId === '33000167000101')).toBe(true);
  });

  it('2. supports multiple roles for the same asset (e.g. FUND vs. FUND_ADMINISTRATOR)', async () => {
    const fundProfile = await repo.upsert({
      assetId: testAssetId,
      entityRole: 'FUND',
      taxId: '11.728.688/0001-47',
      legalName: 'CSHG LOGISTICA FII',
      source: 'CANONICAL_INTERNAL',
      isConfirmed: true,
    });

    const adminProfile = await repo.upsert({
      assetId: testAssetId,
      entityRole: 'FUND_ADMINISTRATOR',
      taxId: '61.532.644/0001-15',
      legalName: 'CREDIT SUISSE HEDGING-GRIFFO',
      source: 'CANONICAL_INTERNAL',
      isConfirmed: true,
    });

    expect(fundProfile.entityRole).toBe('FUND');
    expect(adminProfile.entityRole).toBe('FUND_ADMINISTRATOR');

    const list = await repo.findByAssetId(testAssetId);
    const fund = list.find((i) => i.entityRole === 'FUND');
    const admin = list.find((i) => i.entityRole === 'FUND_ADMINISTRATOR');

    expect(fund?.taxId).toBe('11728688000147');
    expect(admin?.taxId).toBe('61532644000115');
  });

  it('3. supports user-scoped override with strict tenant isolation', async () => {
    // User A sets a custom manual override
    const override = await repo.upsert({
      assetId: testAssetId,
      entityRole: 'ISSUER',
      taxId: '00.000.000/0001-91',
      legalName: 'BANCO DO BRASIL S.A. OVERRIDE',
      source: 'USER_ENTERED',
      userId: testUserId,
      isConfirmed: true,
    });

    expect(override.userId).toBe(testUserId);
    expect(override.source).toBe('USER_ENTERED');

    // Query for User A: includes canonical + User A's override
    const forUserA = await repo.findByAssetId(testAssetId, { userId: testUserId });
    const resolvedUserA = resolveEffectiveFiscalIdentity(forUserA, 'ISSUER', testUserId);
    expect(resolvedUserA?.taxId).toBe('00000000000191');

    // Query for User B: does NOT see User A's override, falls back to canonical
    const forUserB = await repo.findByAssetId(testAssetId, { userId: testOtherUserId });
    const resolvedUserB = resolveEffectiveFiscalIdentity(forUserB, 'ISSUER', testOtherUserId);
    expect(resolvedUserB?.taxId).toBe('33000167000101'); // Original Petrobras canonical

    // Reversible: user can delete their manual override
    const deleted = await repo.deleteUserOverride(testAssetId, 'ISSUER', testUserId);
    expect(deleted).toBe(true);

    const forUserAAfterDelete = await repo.findByAssetId(testAssetId, { userId: testUserId });
    const resolvedAfterDelete = resolveEffectiveFiscalIdentity(forUserAAfterDelete, 'ISSUER', testUserId);
    expect(resolvedAfterDelete?.taxId).toBe('33000167000101'); // Back to canonical
  });

  it('4. seedFromRegistry is deterministic and fully idempotent', async () => {
    const assetRecord = await prisma.asset.findUnique({ where: { id: testAssetId } });
    if (!assetRecord) throw new Error('Asset missing');

    const sampleRegistry = {
      [assetRecord.ticker]: {
        ticker: assetRecord.ticker,
        assetType: 'STOCK' as const,
        legalName: 'TEST STOCK S.A.',
        cnpj: '33.592.510/0001-54', // Vale CNPJ
        source: 'CVM_CAD',
      },
    };

    // Run 1
    const res1 = await seedService.seedFromRegistry(sampleRegistry);
    expect(res1.matchedAssetsCount).toBe(1);
    expect(res1.seededProfilesCount).toBeGreaterThanOrEqual(1);

    // Run 2 (idempotency check)
    const res2 = await seedService.seedFromRegistry(sampleRegistry);
    expect(res2.matchedAssetsCount).toBe(1);

    // Confirm stored profile
    const profiles = await repo.findByAssetId(testAssetId);
    expect(profiles.some((p) => p.taxId === '33592510000154')).toBe(true);
  });
});
