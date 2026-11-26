import { describe, it, expect, beforeEach, afterAll } from 'vitest';
import { randomUUID } from 'crypto';
import { DuplicateTransferCostReconstructionError, TransferCostReconstructionRepository } from '@atlas/database';
import { getTestPrismaClient, cleanDatabase, seedBaseFixtures } from './setup';

describe('APP-23D-R3B-R3: transfer cost reconstruction persistence (migration 53)', () => {
  const prisma = getTestPrismaClient();
  const repository = new TransferCostReconstructionRepository(prisma);

  async function fixtures() {
    const base = await seedBaseFixtures();
    const assetId = randomUUID();
    await prisma.asset.create({
      data: {
        id: assetId,
        ticker: `TSA${Math.floor(Math.random() * 9000 + 1000)}`,
        name: 'ITSA4 test asset',
        type: 'STOCK',
        currency: 'BRL',
        exchange: 'BVMF',
      },
    });
    const transferId = randomUUID();
    await prisma.transaction.create({
      data: {
        id: transferId,
        portfolioId: base.portfolioId,
        accountId: base.accountId,
        assetId,
        type: 'TRANSFER_IN',
        tradeDate: new Date('2025-12-31T00:00:00.000Z'),
        currency: 'BRL',
        quantity: '1200.54',
        source: 'B3',
        provider: 'B3',
        notes: 'relatorio-consolidado-anual-2025.xlsx',
      },
    });
    return { ...base, assetId, transferId };
  }

  function inputFor(f: Awaited<ReturnType<typeof fixtures>>, eventId = randomUUID()) {
    return {
      eventId: `tcr_${eventId.replace(/-/g, '').slice(0, 24)}`,
      portfolioId: f.portfolioId,
      assetId: f.assetId,
      accountId: f.accountId,
      sourceTransferTransactionId: f.transferId,
      gapId: 'evg_3e4ae2299545c8e8',
      quantityCovered: '1200.54',
      declaredTotalCost: '9700.3632',
      declaredUnitCost: '8.08',
      currency: 'BRL',
      acquisitionDate: '2018-10-10',
      evidenceStrength: 'OWNER_DECLARATION_ONLY',
      documentaryStatus: 'PRIMARY_DOCUMENT_ABSENT',
      evidenceFingerprint: 'a'.repeat(64),
      ledgerFingerprint: 'b'.repeat(64),
      policyVersion: 'OWNER_DECLARATION_COST_POLICY_V1',
      policyId: 'C',
      sourceType: 'OWNER_DECLARATION_CONFIRMED',
      sourceReference: 'cost_basis_evidence',
      reason: 'OWNER_DECLARED_HISTORICAL_COST_WITHOUT_PRIMARY_DOCUMENT',
      priorInstitutionStatus: 'UNKNOWN',
      priorInstitutionName: null,
      actorPrincipalId: f.userId,
      acknowledgementKey: 'OWNER_DECLARATION_AND_PRIMARY_DOCUMENT_ABSENT_V1',
      fingerprint: 'c'.repeat(64),
      recordedAt: new Date('2026-11-25T23:00:00.000Z'),
      lots: [
        {
          evidenceRecordId: randomUUID(),
          evidenceVersion: 2,
          quantityCovered: '1000',
          unitCost: '8.08',
          totalCost: '8080',
          currency: 'BRL',
          acquisitionDate: '2018-10-10',
          source: 'MANUAL_CONFIRMED',
          sourceReference: 'app',
        },
        {
          evidenceRecordId: randomUUID(),
          evidenceVersion: 2,
          quantityCovered: '0.54',
          unitCost: '8.08',
          totalCost: '4.3632',
          currency: 'BRL',
          acquisitionDate: '2018-10-10',
          source: 'MANUAL_CONFIRMED',
          sourceReference: 'app',
        },
        {
          evidenceRecordId: randomUUID(),
          evidenceVersion: 2,
          quantityCovered: '200',
          unitCost: '8.08',
          totalCost: '1616',
          currency: 'BRL',
          acquisitionDate: '2018-10-10',
          source: 'MANUAL_CONFIRMED',
          sourceReference: 'app',
        },
      ],
    };
  }

  beforeEach(async () => {
    await cleanDatabase();
  });

  afterAll(async () => {
    await cleanDatabase();
  });

  it('creates the append-only header and preserves every historical lot', async () => {
    const f = await fixtures();
    const input = inputFor(f);
    const created = await repository.createWithLots(input);

    expect(created.record.eventId).toBe(input.eventId);
    expect(created.record.quantityCovered).toBe('1200.54');
    expect(created.record.declaredTotalCost).toBe('9700.3632');
    expect(created.record.acquisitionDate).toBe('2018-10-10');
    expect(created.record.evidenceStrength).toBe('OWNER_DECLARATION_ONLY');
    expect(created.record.documentaryStatus).toBe('PRIMARY_DOCUMENT_ABSENT');
    expect(created.record.policyVersion).toBe('OWNER_DECLARATION_COST_POLICY_V1');
    expect(created.record.status).toBe('ACTIVE');
    expect(created.lots).toHaveLength(3);
    expect(created.lots.map((lot) => lot.quantityCovered).sort()).toEqual(['0.54', '1000', '200']);
    expect(created.lots.map((lot) => lot.totalCost).sort()).toEqual(['1616', '4.3632', '8080']);

    const active = await repository.findActiveBySourceTransfer(f.portfolioId, f.transferId);
    expect(active?.record.id).toBe(created.record.id);
    const list = await repository.listActiveByPortfolio(f.portfolioId);
    expect(list).toHaveLength(1);
  });

  it('keeps the original TRANSFER_IN byte-identical', async () => {
    const f = await fixtures();
    const snapshot = await prisma.transaction.findUniqueOrThrow({ where: { id: f.transferId } });
    await repository.createWithLots(inputFor(f));
    const after = await prisma.transaction.findUniqueOrThrow({ where: { id: f.transferId } });
    expect(after).toEqual(snapshot);
    const count = await prisma.transaction.count();
    expect(count).toBe(1);
  });

  it('rejects a second ACTIVE reconstruction for the same source transfer', async () => {
    const f = await fixtures();
    await repository.createWithLots(inputFor(f));
    await expect(repository.createWithLots(inputFor(f))).rejects.toBeInstanceOf(
      DuplicateTransferCostReconstructionError,
    );
  });

  it('allows a superseding revision after the previous one is marked SUPERSEDED', async () => {
    const f = await fixtures();
    const first = await repository.createWithLots(inputFor(f));
    await prisma.transferCostReconstructionRecord.update({
      where: { id: first.record.id },
      data: { status: 'SUPERSEDED' },
    });
    const second = await repository.createWithLots(inputFor(f));
    expect(second.record.status).toBe('ACTIVE');
    const list = await repository.listActiveByPortfolio(f.portfolioId);
    expect(list).toHaveLength(1);
    expect(list[0]!.record.id).toBe(second.record.id);
    const history = await prisma.transferCostReconstructionRecord.count();
    expect(history).toBe(2);
  });

  it('enforces schema constraints and the partial ACTIVE unique index', async () => {
    const table = await prisma.$queryRawUnsafe<Array<{ table: string | null }>>(
      `SELECT to_regclass('public.transfer_cost_reconstructions')::text AS table`,
    );
    expect(table[0]?.table).not.toBeNull();
    const lots = await prisma.$queryRawUnsafe<Array<{ table: string | null }>>(
      `SELECT to_regclass('public.transfer_cost_reconstruction_lots')::text AS table`,
    );
    expect(lots[0]?.table).not.toBeNull();

    const indexes = await prisma.$queryRawUnsafe<Array<{ indexname: string }>>(
      `SELECT indexname FROM pg_indexes WHERE tablename = 'transfer_cost_reconstructions'`,
    );
    expect(indexes.map((row) => row.indexname)).toContain(
      'transfer_cost_reconstruction_active_source_uniq',
    );

    const migrations = await prisma.$queryRawUnsafe<Array<{ count: bigint }>>(
      `SELECT count(*) FROM _prisma_migrations WHERE rolled_back_at IS NULL`,
    );
    expect(Number(migrations[0]!.count)).toBeGreaterThanOrEqual(53);

    const applied = await prisma.$queryRawUnsafe<Array<{ migration_name: string }>>(
      `SELECT migration_name FROM _prisma_migrations WHERE rolled_back_at IS NULL AND migration_name LIKE '%transfer_cost_reconstructions%'`,
    );
    expect(applied).toHaveLength(1);
  });
});
