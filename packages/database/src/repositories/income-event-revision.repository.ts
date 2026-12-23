import { PrismaClient, Prisma, IncomeEventRevisionRecord } from '@prisma/client';
import { LocalDate } from '@atlas/domain';
import { DateConverter } from '../mappers/date-converter';
import { DecimalConverter } from '../mappers/decimal-converter';

export interface IncomeEventRevisionEntity {
  readonly id: string;
  readonly portfolioId: string;
  readonly accountId: string;
  readonly assetId: string;
  readonly identityKey: string;
  readonly revisionNumber: number;
  readonly incomeType: 'DIVIDEND' | 'JCP' | 'FII_INCOME' | 'OTHER_INCOME';
  readonly status: 'ANNOUNCED' | 'ENTITLED' | 'PAYABLE' | 'PAID' | 'CANCELLED';
  readonly currency: string;
  readonly declaredDate: string | null;
  readonly recordDate: string | null;
  readonly exDate: string | null;
  readonly paymentDate: string | null;
  readonly eligibleQuantity: string | null;
  readonly amountPerUnit: string | null;
  readonly grossAmount: string;
  readonly withholdingTax: string | null;
  readonly netAmount: string;
  readonly paidTransactionId: string | null;
  readonly sourceType:
    | 'B3_FILE'
    | 'XP_FILE'
    | 'AVENUE'
    | 'MANUAL'
    | 'PROVIDER'
    | 'LEDGER_TRANSACTION';
  readonly sourceName: string;
  readonly sourceReference: string | null;
  readonly externalId: string | null;
  readonly observedAt: string;
  readonly metadata: Readonly<Record<string, unknown>> | null;
  readonly createdAt: string;
}

export interface AppendIncomeEventRevisionInput {
  readonly id?: string;
  readonly portfolioId: string;
  readonly accountId: string;
  readonly assetId: string;
  readonly identityKey: string;
  readonly revisionNumber?: number; // auto-increments if omitted
  readonly incomeType: IncomeEventRevisionEntity['incomeType'];
  readonly status: IncomeEventRevisionEntity['status'];
  readonly currency: string;
  readonly declaredDate?: string | null;
  readonly recordDate?: string | null;
  readonly exDate?: string | null;
  readonly paymentDate?: string | null;
  readonly eligibleQuantity?: string | null;
  readonly amountPerUnit?: string | null;
  readonly grossAmount: string;
  readonly withholdingTax?: string | null;
  readonly netAmount: string;
  readonly paidTransactionId?: string | null;
  readonly sourceType: IncomeEventRevisionEntity['sourceType'];
  readonly sourceName: string;
  readonly sourceReference?: string | null;
  readonly externalId?: string | null;
  readonly observedAt: Date | string;
  readonly metadata?: Readonly<Record<string, unknown>> | null;
}

/**
 * Append-only repository contract for `income_event_revisions`.
 * STRICT INVARIANT: Zero update or delete methods exposed.
 */
export interface IIncomeEventRevisionRepository {
  appendRevision(input: AppendIncomeEventRevisionInput): Promise<IncomeEventRevisionEntity>;
  findByPortfolioId(portfolioId: string): Promise<readonly IncomeEventRevisionEntity[]>;
  findByIdentityKey(
    portfolioId: string,
    identityKey: string,
  ): Promise<readonly IncomeEventRevisionEntity[]>;
  findByPaidTransactionId(
    portfolioId: string,
    paidTransactionId: string,
  ): Promise<IncomeEventRevisionEntity | null>;
}

function toLocalDateOrUndefined(iso: string | null | undefined): Date | null {
  if (!iso) return null;
  return DateConverter.toPersistence(LocalDate.from(iso)) ?? null;
}

function toIsoDateOrNull(d: Date | null): string | null {
  if (!d) return null;
  const ld = DateConverter.toDomain(d);
  return ld ? ld.toString() : null;
}

function mapRecordToEntity(raw: IncomeEventRevisionRecord): IncomeEventRevisionEntity {
  return Object.freeze({
    id: raw.id,
    portfolioId: raw.portfolioId,
    accountId: raw.accountId,
    assetId: raw.assetId,
    identityKey: raw.identityKey,
    revisionNumber: raw.revisionNumber,
    incomeType: raw.incomeType as IncomeEventRevisionEntity['incomeType'],
    status: raw.status as IncomeEventRevisionEntity['status'],
    currency: raw.currency,
    declaredDate: toIsoDateOrNull(raw.declaredDate),
    recordDate: toIsoDateOrNull(raw.recordDate),
    exDate: toIsoDateOrNull(raw.exDate),
    paymentDate: toIsoDateOrNull(raw.paymentDate),
    eligibleQuantity: DecimalConverter.toCanonicalString(raw.eligibleQuantity) ?? null,
    amountPerUnit: DecimalConverter.toCanonicalString(raw.amountPerUnit) ?? null,
    grossAmount: DecimalConverter.toCanonicalString(raw.grossAmount)!,
    withholdingTax: DecimalConverter.toCanonicalString(raw.withholdingTax) ?? null,
    netAmount: DecimalConverter.toCanonicalString(raw.netAmount)!,
    paidTransactionId: raw.paidTransactionId ?? null,
    sourceType: raw.sourceType as IncomeEventRevisionEntity['sourceType'],
    sourceName: raw.sourceName,
    sourceReference: raw.sourceReference ?? null,
    externalId: raw.externalId ?? null,
    observedAt: raw.observedAt.toISOString(),
    metadata:
      raw.metadata && typeof raw.metadata === 'object' && !Array.isArray(raw.metadata)
        ? (raw.metadata as Readonly<Record<string, unknown>>)
        : null,
    createdAt: raw.createdAt.toISOString(),
  });
}

export class IncomeEventRevisionRepository implements IIncomeEventRevisionRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async appendRevision(input: AppendIncomeEventRevisionInput): Promise<IncomeEventRevisionEntity> {
    let revisionNumber = input.revisionNumber;
    if (revisionNumber === undefined) {
      const latest = await this.prisma.incomeEventRevisionRecord.findFirst({
        where: { portfolioId: input.portfolioId, identityKey: input.identityKey },
        orderBy: { revisionNumber: 'desc' },
        select: { revisionNumber: true },
      });
      revisionNumber = (latest?.revisionNumber ?? 0) + 1;
    }

    const created = await this.prisma.incomeEventRevisionRecord.create({
      data: {
        ...(input.id ? { id: input.id } : {}),
        portfolioId: input.portfolioId,
        accountId: input.accountId,
        assetId: input.assetId,
        identityKey: input.identityKey,
        revisionNumber,
        incomeType: input.incomeType,
        status: input.status,
        currency: input.currency,
        declaredDate: toLocalDateOrUndefined(input.declaredDate),
        recordDate: toLocalDateOrUndefined(input.recordDate),
        exDate: toLocalDateOrUndefined(input.exDate),
        paymentDate: toLocalDateOrUndefined(input.paymentDate),
        eligibleQuantity: DecimalConverter.toPersistence(input.eligibleQuantity ?? undefined),
        amountPerUnit: DecimalConverter.toPersistence(input.amountPerUnit ?? undefined),
        grossAmount: DecimalConverter.toPersistence(input.grossAmount)!,
        withholdingTax: DecimalConverter.toPersistence(input.withholdingTax ?? undefined),
        netAmount: DecimalConverter.toPersistence(input.netAmount)!,
        paidTransactionId: input.paidTransactionId ?? null,
        sourceType: input.sourceType,
        sourceName: input.sourceName,
        sourceReference: input.sourceReference ?? null,
        externalId: input.externalId ?? null,
        observedAt:
          input.observedAt instanceof Date ? input.observedAt : new Date(input.observedAt),
        metadata:
          input.metadata !== undefined && input.metadata !== null
            ? (input.metadata as Prisma.InputJsonValue)
            : Prisma.JsonNull,
      },
    });

    return mapRecordToEntity(created);
  }

  async findByPortfolioId(portfolioId: string): Promise<readonly IncomeEventRevisionEntity[]> {
    const rows = await this.prisma.incomeEventRevisionRecord.findMany({
      where: { portfolioId },
      orderBy: [{ identityKey: 'asc' }, { revisionNumber: 'asc' }],
    });
    return Object.freeze(rows.map(mapRecordToEntity));
  }

  async findByIdentityKey(
    portfolioId: string,
    identityKey: string,
  ): Promise<readonly IncomeEventRevisionEntity[]> {
    const rows = await this.prisma.incomeEventRevisionRecord.findMany({
      where: { portfolioId, identityKey },
      orderBy: [{ revisionNumber: 'asc' }],
    });
    return Object.freeze(rows.map(mapRecordToEntity));
  }

  async findByPaidTransactionId(
    portfolioId: string,
    paidTransactionId: string,
  ): Promise<IncomeEventRevisionEntity | null> {
    const row = await this.prisma.incomeEventRevisionRecord.findFirst({
      where: { portfolioId, paidTransactionId },
      orderBy: [{ revisionNumber: 'desc' }],
    });
    return row ? mapRecordToEntity(row) : null;
  }
}
