import { Prisma, PrismaClient } from '@prisma/client';
import {
  CreateTransferCostReconstructionInput,
  ITransferCostReconstructionRepository,
  TransferCostReconstructionAggregate,
  TransferCostReconstructionLotRow,
  TransferCostReconstructionRow,
  TransferCostReconstructionStatus,
} from './interfaces';
import { PersistenceError } from '../errors/persistence-error';
import { DuplicateTransferCostReconstructionError } from '../errors/duplicate-transfer-cost-reconstruction-error';

type PrismaReconstructionRow = {
  id: string;
  eventId: string;
  portfolioId: string;
  assetId: string;
  accountId: string;
  sourceTransferTransactionId: string;
  gapId: string;
  quantityCovered: Prisma.Decimal;
  declaredTotalCost: Prisma.Decimal;
  declaredUnitCost: Prisma.Decimal;
  currency: string;
  acquisitionDate: Date;
  evidenceStrength: string;
  documentaryStatus: string;
  evidenceFingerprint: string;
  ledgerFingerprint: string;
  policyVersion: string;
  policyId: string;
  sourceType: string;
  sourceReference: string;
  reason: string;
  priorInstitutionStatus: string;
  priorInstitutionName: string | null;
  actorPrincipalId: string;
  acknowledgementKey: string;
  fingerprint: string;
  status: string;
  supersedesId: string | null;
  recordedAt: Date;
  createdAt: Date;
};

type PrismaLotRow = {
  id: string;
  reconstructionId: string;
  evidenceRecordId: string;
  evidenceVersion: number;
  quantityCovered: Prisma.Decimal;
  unitCost: Prisma.Decimal | null;
  totalCost: Prisma.Decimal;
  currency: string;
  acquisitionDate: Date;
  source: string;
  sourceReference: string;
};

function toIsoDate(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function toDateAtUtcMidnight(value: string): Date {
  return new Date(`${value}T00:00:00.000Z`);
}

/**
 * APP-23D-R3B-R3 — append-only transfer cost reconstructions.
 *
 * Writes are transactional (header + preserved lot rows). The unique partial
 * index `(portfolio_id, source_transfer_transaction_id) WHERE status='ACTIVE'`
 * is the concurrency barrier. No update/delete method exists: history is
 * preserved by inserting a new revision that supersedes the previous one.
 */
export class TransferCostReconstructionRepository
  implements ITransferCostReconstructionRepository
{
  constructor(private readonly prisma: PrismaClient) {}

  private mapRecord(row: PrismaReconstructionRow): TransferCostReconstructionRow {
    return {
      id: row.id,
      eventId: row.eventId,
      portfolioId: row.portfolioId,
      assetId: row.assetId,
      accountId: row.accountId,
      sourceTransferTransactionId: row.sourceTransferTransactionId,
      gapId: row.gapId,
      quantityCovered: row.quantityCovered.toString(),
      declaredTotalCost: row.declaredTotalCost.toString(),
      declaredUnitCost: row.declaredUnitCost.toString(),
      currency: row.currency,
      acquisitionDate: toIsoDate(row.acquisitionDate),
      evidenceStrength: row.evidenceStrength,
      documentaryStatus: row.documentaryStatus,
      evidenceFingerprint: row.evidenceFingerprint,
      ledgerFingerprint: row.ledgerFingerprint,
      policyVersion: row.policyVersion,
      policyId: row.policyId,
      sourceType: row.sourceType,
      sourceReference: row.sourceReference,
      reason: row.reason,
      priorInstitutionStatus: row.priorInstitutionStatus,
      priorInstitutionName: row.priorInstitutionName,
      actorPrincipalId: row.actorPrincipalId,
      acknowledgementKey: row.acknowledgementKey,
      fingerprint: row.fingerprint,
      status: row.status as TransferCostReconstructionStatus,
      supersedesId: row.supersedesId,
      recordedAt: row.recordedAt,
      createdAt: row.createdAt,
    };
  }

  private mapLot(row: PrismaLotRow): TransferCostReconstructionLotRow {
    return {
      id: row.id,
      reconstructionId: row.reconstructionId,
      evidenceRecordId: row.evidenceRecordId,
      evidenceVersion: row.evidenceVersion,
      quantityCovered: row.quantityCovered.toString(),
      unitCost: row.unitCost ? row.unitCost.toString() : null,
      totalCost: row.totalCost.toString(),
      currency: row.currency,
      acquisitionDate: toIsoDate(row.acquisitionDate),
      source: row.source,
      sourceReference: row.sourceReference,
    };
  }

  private mapAggregate(row: PrismaReconstructionRow & { lots: PrismaLotRow[] }): TransferCostReconstructionAggregate {
    return {
      record: this.mapRecord(row),
      lots: [...row.lots]
        .sort((a, b) =>
          a.acquisitionDate.getTime() !== b.acquisitionDate.getTime()
            ? a.acquisitionDate.getTime() - b.acquisitionDate.getTime()
            : a.evidenceRecordId.localeCompare(b.evidenceRecordId),
        )
        .map((lot) => this.mapLot(lot)),
    };
  }

  async createWithLots(
    input: CreateTransferCostReconstructionInput,
  ): Promise<TransferCostReconstructionAggregate> {
    try {
      const created = await this.prisma.$transaction(async (tx) => {
        const header = await tx.transferCostReconstructionRecord.create({
          data: {
            eventId: input.eventId,
            portfolioId: input.portfolioId,
            assetId: input.assetId,
            accountId: input.accountId,
            sourceTransferTransactionId: input.sourceTransferTransactionId,
            gapId: input.gapId,
            quantityCovered: input.quantityCovered,
            declaredTotalCost: input.declaredTotalCost,
            declaredUnitCost: input.declaredUnitCost,
            currency: input.currency,
            acquisitionDate: toDateAtUtcMidnight(input.acquisitionDate),
            evidenceStrength: input.evidenceStrength,
            documentaryStatus: input.documentaryStatus,
            evidenceFingerprint: input.evidenceFingerprint,
            ledgerFingerprint: input.ledgerFingerprint,
            policyVersion: input.policyVersion,
            policyId: input.policyId,
            sourceType: input.sourceType,
            sourceReference: input.sourceReference,
            reason: input.reason,
            priorInstitutionStatus: input.priorInstitutionStatus,
            priorInstitutionName: input.priorInstitutionName,
            actorPrincipalId: input.actorPrincipalId,
            acknowledgementKey: input.acknowledgementKey,
            fingerprint: input.fingerprint,
            status: 'ACTIVE',
            supersedesId: null,
            recordedAt: input.recordedAt,
          },
        });
        await tx.transferCostReconstructionLotRecord.createMany({
          data: input.lots.map((lot) => ({
            reconstructionId: header.id,
            evidenceRecordId: lot.evidenceRecordId,
            evidenceVersion: lot.evidenceVersion,
            quantityCovered: lot.quantityCovered,
            unitCost: lot.unitCost,
            totalCost: lot.totalCost,
            currency: lot.currency,
            acquisitionDate: toDateAtUtcMidnight(lot.acquisitionDate),
            source: lot.source,
            sourceReference: lot.sourceReference,
          })),
        });
        const lots = await tx.transferCostReconstructionLotRecord.findMany({
          where: { reconstructionId: header.id },
        });
        return { ...header, lots };
      });
      return this.mapAggregate(created as PrismaReconstructionRow & { lots: PrismaLotRow[] });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new DuplicateTransferCostReconstructionError(input.sourceTransferTransactionId);
      }
      if (error instanceof PersistenceError) throw error;
      throw new PersistenceError('Failed to persist transfer cost reconstruction');
    }
  }

  async findActiveBySourceTransfer(
    portfolioId: string,
    sourceTransferTransactionId: string,
  ): Promise<TransferCostReconstructionAggregate | null> {
    try {
      const row = await this.prisma.transferCostReconstructionRecord.findFirst({
        where: {
          portfolioId,
          sourceTransferTransactionId,
          status: 'ACTIVE',
        },
        include: { lots: true },
      });
      return row ? this.mapAggregate(row as PrismaReconstructionRow & { lots: PrismaLotRow[] }) : null;
    } catch {
      throw new PersistenceError('Failed to load transfer cost reconstruction');
    }
  }

  async listActiveByPortfolio(
    portfolioId: string,
  ): Promise<TransferCostReconstructionAggregate[]> {
    try {
      const rows = await this.prisma.transferCostReconstructionRecord.findMany({
        where: { portfolioId, status: 'ACTIVE' },
        include: { lots: true },
        orderBy: [{ recordedAt: 'asc' }, { id: 'asc' }],
      });
      return rows.map((row) =>
        this.mapAggregate(row as PrismaReconstructionRow & { lots: PrismaLotRow[] }),
      );
    } catch {
      throw new PersistenceError('Failed to list transfer cost reconstructions');
    }
  }

  async findActiveByEventId(
    portfolioId: string,
    eventId: string,
  ): Promise<TransferCostReconstructionAggregate | null> {
    try {
      const row = await this.prisma.transferCostReconstructionRecord.findFirst({
        where: { portfolioId, eventId, status: 'ACTIVE' },
        include: { lots: true },
      });
      return row ? this.mapAggregate(row as PrismaReconstructionRow & { lots: PrismaLotRow[] }) : null;
    } catch {
      throw new PersistenceError('Failed to load transfer cost reconstruction');
    }
  }
}
