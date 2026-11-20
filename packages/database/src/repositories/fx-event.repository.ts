import { randomUUID } from 'node:crypto';
import { Prisma, PrismaClient } from '@prisma/client';
import { DecimalConverter } from '../mappers/decimal-converter';
import { PersistenceError } from '../errors/persistence-error';

/**
 * APP-23G-R1 — canonical two-sided FX event repository.
 *
 * Append-only: create/list only. No update/delete is exposed, mirroring the
 * transaction ledger policy. Amounts are persisted as NUMERIC(38,18) and mapped
 * through canonical decimal strings (never floats).
 */
export interface FxEventRecord {
  readonly id: string;
  readonly portfolioId: string;
  readonly accountId: string;
  /** Civil date `YYYY-MM-DD`. */
  readonly eventDate: string;
  readonly fromCurrency: string;
  readonly fromAmount: string;
  readonly toCurrency: string;
  readonly toAmount: string;
  readonly feeAmount: string | null;
  readonly feeCurrency: string | null;
  readonly rate: string | null;
  readonly source: string;
  readonly provider: string | null;
  readonly sourceReference: string | null;
  readonly externalId: string | null;
  readonly notes: string | null;
  readonly createdAt: Date;
}

export interface CreateFxEventInput {
  readonly portfolioId: string;
  readonly accountId: string;
  readonly eventDate: string;
  readonly fromCurrency: string;
  readonly fromAmount: string;
  readonly toCurrency: string;
  readonly toAmount: string;
  readonly feeAmount?: string | null;
  readonly feeCurrency?: string | null;
  readonly rate?: string | null;
  readonly source?: string;
  readonly provider?: string | null;
  readonly sourceReference?: string | null;
  readonly externalId?: string | null;
  readonly notes?: string | null;
}

export interface IFxEventRepository {
  create(input: CreateFxEventInput): Promise<FxEventRecord>;
  findByPortfolioId(
    portfolioId: string,
    options?: { endDate?: string },
  ): Promise<FxEventRecord[]>;
  findByProviderExternalId(
    portfolioId: string,
    provider: string,
    externalId: string,
  ): Promise<FxEventRecord | null>;
}

function formatDateOnly(date: Date): string {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(
    date.getUTCDate(),
  ).padStart(2, '0')}`;
}

function toRecord(row: {
  id: string;
  portfolioId: string;
  accountId: string;
  eventDate: Date;
  fromCurrency: string;
  fromAmount: Prisma.Decimal;
  toCurrency: string;
  toAmount: Prisma.Decimal;
  feeAmount: Prisma.Decimal | null;
  feeCurrency: string | null;
  rate: Prisma.Decimal | null;
  source: string;
  provider: string | null;
  sourceReference: string | null;
  externalId: string | null;
  notes: string | null;
  createdAt: Date;
}): FxEventRecord {
  return Object.freeze({
    id: String(row.id),
    portfolioId: String(row.portfolioId),
    accountId: String(row.accountId),
    eventDate: formatDateOnly(row.eventDate),
    fromCurrency: String(row.fromCurrency),
    fromAmount: DecimalConverter.toCanonicalString(row.fromAmount)!,
    toCurrency: String(row.toCurrency),
    toAmount: DecimalConverter.toCanonicalString(row.toAmount)!,
    feeAmount: row.feeAmount ? DecimalConverter.toCanonicalString(row.feeAmount) : null,
    feeCurrency: row.feeCurrency ?? null,
    rate: row.rate ? DecimalConverter.toCanonicalString(row.rate) : null,
    source: String(row.source),
    provider: row.provider ?? null,
    sourceReference: row.sourceReference ?? null,
    externalId: row.externalId ?? null,
    notes: row.notes ?? null,
    createdAt: row.createdAt,
  });
}

export class FxEventRepository implements IFxEventRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async create(input: CreateFxEventInput): Promise<FxEventRecord> {
    try {
      const created = await this.prisma.fxEvent.create({
        data: {
          id: randomUUID(),
          portfolioId: input.portfolioId,
          accountId: input.accountId,
          eventDate: new Date(`${input.eventDate}T00:00:00.000Z`),
          fromCurrency: input.fromCurrency,
          fromAmount: DecimalConverter.toPersistence(input.fromAmount) as Prisma.Decimal,
          toCurrency: input.toCurrency,
          toAmount: DecimalConverter.toPersistence(input.toAmount) as Prisma.Decimal,
          feeAmount: input.feeAmount
            ? (DecimalConverter.toPersistence(input.feeAmount) as Prisma.Decimal)
            : null,
          feeCurrency: input.feeCurrency ?? null,
          rate: input.rate ? (DecimalConverter.toPersistence(input.rate) as Prisma.Decimal) : null,
          source: input.source ?? 'MANUAL',
          provider: input.provider ?? null,
          sourceReference: input.sourceReference ?? null,
          externalId: input.externalId ?? null,
          notes: input.notes ?? null,
        },
      });
      return toRecord(created);
    } catch (error: unknown) {
      throw new PersistenceError(
        'Failed to persist FX event',
        error instanceof Error && 'code' in error && typeof (error as { code: unknown }).code === 'string'
          ? String((error as { code: string }).code)
          : 'PERSISTENCE.ERROR',
      );
    }
  }

  async findByPortfolioId(
    portfolioId: string,
    options: { endDate?: string } = {},
  ): Promise<FxEventRecord[]> {
    const rows = await this.prisma.fxEvent.findMany({
      where: {
        portfolioId,
        ...(options.endDate
          ? { eventDate: { lte: new Date(`${options.endDate}T00:00:00.000Z`) } }
          : {}),
      },
      orderBy: [{ eventDate: 'asc' }, { createdAt: 'asc' }, { id: 'asc' }],
    });
    return rows.map(toRecord);
  }

  async findByProviderExternalId(
    portfolioId: string,
    provider: string,
    externalId: string,
  ): Promise<FxEventRecord | null> {
    const row = await this.prisma.fxEvent.findFirst({
      where: { portfolioId, provider, externalId },
    });
    return row ? toRecord(row) : null;
  }
}
