import { Prisma, type PrismaClient } from '@prisma/client';

function toUtcDate(civilDate: string | null | undefined): Date | null {
  if (!civilDate) return null;
  const [y, m, d] = civilDate.split('-').map(Number);
  return new Date(Date.UTC(y!, (m ?? 1) - 1, d ?? 1));
}

function fromUtcDate(d: Date | null): string | null {
  if (!d) return null;
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export type PersistedSyncRunStatus = 'STARTED' | 'SUCCEEDED' | 'PARTIAL' | 'FAILED';

export interface PersistedIncomeProviderSyncRun {
  readonly id: string;
  readonly portfolioId: string;
  readonly provider: string;
  readonly mode: 'DRY_RUN';
  readonly status: PersistedSyncRunStatus;
  readonly startedAt: string;
  readonly finishedAt: string | null;
  readonly requestedAssets: readonly string[];
  readonly fetchedCount: number;
  readonly normalizedCount: number;
  readonly matchedCount: number;
  readonly newCandidateCount: number;
  readonly revisionCandidateCount: number;
  readonly noEntitlementCount: number;
  readonly ambiguousCount: number;
  readonly conflictCount: number;
  readonly unresolvedCount: number;
  readonly rejectedCount: number;
  readonly projectedReceivableDelta: string;
  readonly anomalyFlags: readonly string[];
  readonly errorSummary: string | null;
  readonly createdAt: string;
}

export interface CreateIncomeProviderSyncRunInput {
  readonly portfolioId: string;
  readonly provider: string;
  readonly mode: 'DRY_RUN';
  readonly startedAt: Date;
  readonly requestedAssets: readonly string[];
}

export interface FinishIncomeProviderSyncRunInput {
  readonly id: string;
  readonly status: Exclude<PersistedSyncRunStatus, 'STARTED'>;
  readonly finishedAt: Date;
  readonly fetchedCount: number;
  readonly normalizedCount: number;
  readonly matchedCount: number;
  readonly newCandidateCount: number;
  readonly revisionCandidateCount: number;
  readonly noEntitlementCount: number;
  readonly ambiguousCount: number;
  readonly conflictCount: number;
  readonly unresolvedCount: number;
  readonly rejectedCount: number;
  readonly projectedReceivableDelta: string;
  readonly anomalyFlags: readonly string[];
  readonly errorSummary: string | null;
}

export interface IIncomeProviderSyncRunRepository {
  create(input: CreateIncomeProviderSyncRunInput): Promise<PersistedIncomeProviderSyncRun>;
  markFinished(input: FinishIncomeProviderSyncRunInput): Promise<PersistedIncomeProviderSyncRun>;
  findById(id: string): Promise<PersistedIncomeProviderSyncRun | null>;
  findRecentByPortfolio(portfolioId: string, limit?: number): Promise<readonly PersistedIncomeProviderSyncRun[]>;
}

export interface PersistedIncomeEventObservation {
  readonly id: string;
  readonly portfolioId: string;
  readonly syncRunId: string;
  readonly observationFingerprint: string;
  readonly provider: string;
  readonly providerEventId: string | null;
  readonly providerSourceType: string;
  readonly sourceAuthorityTier: number;
  readonly ticker: string;
  readonly assetId: string | null;
  readonly normalizedIncomeType: string;
  readonly currency: string;
  readonly declaredDate: string | null;
  readonly recordDate: string | null;
  readonly exDate: string | null;
  readonly paymentDate: string | null;
  readonly rawRate: string | null;
  readonly grossAmount: string | null;
  readonly withholdingTax: string | null;
  readonly rawPayloadHash: string;
  readonly adapterVersion: string;
  readonly observedAt: string;
  readonly normalizedPayload: Readonly<Record<string, unknown>>;
  readonly createdAt: string;
}

export interface AppendIncomeEventObservationInput {
  readonly portfolioId: string;
  readonly syncRunId: string;
  readonly observationFingerprint: string;
  readonly provider: string;
  readonly providerEventId?: string | null;
  readonly providerSourceType: string;
  readonly sourceAuthorityTier: number;
  readonly ticker: string;
  readonly assetId?: string | null;
  readonly normalizedIncomeType: string;
  readonly currency: string;
  readonly declaredDate?: string | null;
  readonly recordDate?: string | null;
  readonly exDate?: string | null;
  readonly paymentDate?: string | null;
  readonly rawRate?: string | null;
  readonly grossAmount?: string | null;
  readonly withholdingTax?: string | null;
  readonly rawPayloadHash: string;
  readonly adapterVersion: string;
  readonly observedAt: Date;
  readonly normalizedPayload: Readonly<Record<string, unknown>>;
}

/**
 * Append-only observation repository. Intentionally exposes NO update or delete methods.
 */
export interface IIncomeEventObservationRepository {
  appendIfAbsent(
    input: AppendIncomeEventObservationInput,
  ): Promise<{ readonly created: boolean; readonly record: PersistedIncomeEventObservation }>;
  findByPortfolioId(portfolioId: string): Promise<readonly PersistedIncomeEventObservation[]>;
  findBySyncRunId(syncRunId: string): Promise<readonly PersistedIncomeEventObservation[]>;
  countByPortfolioId(portfolioId: string): Promise<number>;
}

function mapSyncRun(r: {
  id: string;
  portfolioId: string;
  provider: string;
  mode: string;
  status: string;
  startedAt: Date;
  finishedAt: Date | null;
  requestedAssets: Prisma.JsonValue;
  fetchedCount: number;
  normalizedCount: number;
  matchedCount: number;
  newCandidateCount: number;
  revisionCandidateCount: number;
  noEntitlementCount: number;
  ambiguousCount: number;
  conflictCount: number;
  unresolvedCount: number;
  rejectedCount: number;
  projectedReceivableDelta: Prisma.Decimal;
  anomalyFlags: Prisma.JsonValue | null;
  errorSummary: string | null;
  createdAt: Date;
}): PersistedIncomeProviderSyncRun {
  return Object.freeze({
    id: r.id,
    portfolioId: r.portfolioId,
    provider: r.provider,
    mode: 'DRY_RUN',
    status: r.status as PersistedSyncRunStatus,
    startedAt: r.startedAt.toISOString(),
    finishedAt: r.finishedAt ? r.finishedAt.toISOString() : null,
    requestedAssets: Array.isArray(r.requestedAssets) ? (r.requestedAssets as string[]) : [],
    fetchedCount: r.fetchedCount,
    normalizedCount: r.normalizedCount,
    matchedCount: r.matchedCount,
    newCandidateCount: r.newCandidateCount,
    revisionCandidateCount: r.revisionCandidateCount,
    noEntitlementCount: r.noEntitlementCount,
    ambiguousCount: r.ambiguousCount,
    conflictCount: r.conflictCount,
    unresolvedCount: r.unresolvedCount,
    rejectedCount: r.rejectedCount,
    projectedReceivableDelta: r.projectedReceivableDelta.toString(),
    anomalyFlags: Array.isArray(r.anomalyFlags) ? (r.anomalyFlags as string[]) : [],
    errorSummary: r.errorSummary,
    createdAt: r.createdAt.toISOString(),
  });
}

function mapObservation(r: {
  id: string;
  portfolioId: string;
  syncRunId: string;
  observationFingerprint: string;
  provider: string;
  providerEventId: string | null;
  providerSourceType: string;
  sourceAuthorityTier: number;
  ticker: string;
  assetId: string | null;
  normalizedIncomeType: string;
  currency: string;
  declaredDate: Date | null;
  recordDate: Date | null;
  exDate: Date | null;
  paymentDate: Date | null;
  rawRate: Prisma.Decimal | null;
  grossAmount: Prisma.Decimal | null;
  withholdingTax: Prisma.Decimal | null;
  rawPayloadHash: string;
  adapterVersion: string;
  observedAt: Date;
  normalizedPayload: Prisma.JsonValue;
  createdAt: Date;
}): PersistedIncomeEventObservation {
  return Object.freeze({
    id: r.id,
    portfolioId: r.portfolioId,
    syncRunId: r.syncRunId,
    observationFingerprint: r.observationFingerprint,
    provider: r.provider,
    providerEventId: r.providerEventId,
    providerSourceType: r.providerSourceType,
    sourceAuthorityTier: r.sourceAuthorityTier,
    ticker: r.ticker,
    assetId: r.assetId,
    normalizedIncomeType: r.normalizedIncomeType,
    currency: r.currency,
    declaredDate: fromUtcDate(r.declaredDate),
    recordDate: fromUtcDate(r.recordDate),
    exDate: fromUtcDate(r.exDate),
    paymentDate: fromUtcDate(r.paymentDate),
    rawRate: r.rawRate ? r.rawRate.toString() : null,
    grossAmount: r.grossAmount ? r.grossAmount.toString() : null,
    withholdingTax: r.withholdingTax ? r.withholdingTax.toString() : null,
    rawPayloadHash: r.rawPayloadHash,
    adapterVersion: r.adapterVersion,
    observedAt: r.observedAt.toISOString(),
    normalizedPayload:
      r.normalizedPayload && typeof r.normalizedPayload === 'object' && !Array.isArray(r.normalizedPayload)
        ? (r.normalizedPayload as Record<string, unknown>)
        : {},
    createdAt: r.createdAt.toISOString(),
  });
}

export class IncomeProviderSyncRunRepository implements IIncomeProviderSyncRunRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async create(input: CreateIncomeProviderSyncRunInput): Promise<PersistedIncomeProviderSyncRun> {
    const created = await this.prisma.incomeProviderSyncRunRecord.create({
      data: {
        portfolioId: input.portfolioId,
        provider: input.provider,
        mode: input.mode,
        status: 'STARTED',
        startedAt: input.startedAt,
        requestedAssets: [...input.requestedAssets] as unknown as Prisma.InputJsonValue,
      },
    });
    return mapSyncRun(created);
  }

  async markFinished(input: FinishIncomeProviderSyncRunInput): Promise<PersistedIncomeProviderSyncRun> {
    const updated = await this.prisma.incomeProviderSyncRunRecord.update({
      where: { id: input.id },
      data: {
        status: input.status,
        finishedAt: input.finishedAt,
        fetchedCount: input.fetchedCount,
        normalizedCount: input.normalizedCount,
        matchedCount: input.matchedCount,
        newCandidateCount: input.newCandidateCount,
        revisionCandidateCount: input.revisionCandidateCount,
        noEntitlementCount: input.noEntitlementCount,
        ambiguousCount: input.ambiguousCount,
        conflictCount: input.conflictCount,
        unresolvedCount: input.unresolvedCount,
        rejectedCount: input.rejectedCount,
        projectedReceivableDelta: new Prisma.Decimal(input.projectedReceivableDelta),
        anomalyFlags: [...input.anomalyFlags] as unknown as Prisma.InputJsonValue,
        errorSummary: input.errorSummary,
      },
    });
    return mapSyncRun(updated);
  }

  async findById(id: string): Promise<PersistedIncomeProviderSyncRun | null> {
    const row = await this.prisma.incomeProviderSyncRunRecord.findUnique({ where: { id } });
    return row ? mapSyncRun(row) : null;
  }

  async findRecentByPortfolio(
    portfolioId: string,
    limit = 20,
  ): Promise<readonly PersistedIncomeProviderSyncRun[]> {
    const rows = await this.prisma.incomeProviderSyncRunRecord.findMany({
      where: { portfolioId },
      orderBy: { startedAt: 'desc' },
      take: limit,
    });
    return rows.map(mapSyncRun);
  }
}

export class IncomeEventObservationRepository implements IIncomeEventObservationRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async appendIfAbsent(
    input: AppendIncomeEventObservationInput,
  ): Promise<{ readonly created: boolean; readonly record: PersistedIncomeEventObservation }> {
    const existing = await this.prisma.incomeEventObservationRecord.findUnique({
      where: {
        portfolioId_observationFingerprint: {
          portfolioId: input.portfolioId,
          observationFingerprint: input.observationFingerprint,
        },
      },
    });
    if (existing) {
      return { created: false, record: mapObservation(existing) };
    }

    const created = await this.prisma.incomeEventObservationRecord.create({
      data: {
        portfolioId: input.portfolioId,
        syncRunId: input.syncRunId,
        observationFingerprint: input.observationFingerprint,
        provider: input.provider,
        providerEventId: input.providerEventId ?? null,
        providerSourceType: input.providerSourceType,
        sourceAuthorityTier: input.sourceAuthorityTier,
        ticker: input.ticker,
        assetId: input.assetId ?? null,
        normalizedIncomeType: input.normalizedIncomeType,
        currency: input.currency,
        declaredDate: toUtcDate(input.declaredDate),
        recordDate: toUtcDate(input.recordDate),
        exDate: toUtcDate(input.exDate),
        paymentDate: toUtcDate(input.paymentDate),
        rawRate: input.rawRate ? new Prisma.Decimal(input.rawRate) : null,
        grossAmount: input.grossAmount ? new Prisma.Decimal(input.grossAmount) : null,
        withholdingTax: input.withholdingTax ? new Prisma.Decimal(input.withholdingTax) : null,
        rawPayloadHash: input.rawPayloadHash,
        adapterVersion: input.adapterVersion,
        observedAt: input.observedAt,
        normalizedPayload: input.normalizedPayload as unknown as Prisma.InputJsonValue,
      },
    });
    return { created: true, record: mapObservation(created) };
  }

  async findByPortfolioId(portfolioId: string): Promise<readonly PersistedIncomeEventObservation[]> {
    const rows = await this.prisma.incomeEventObservationRecord.findMany({
      where: { portfolioId },
      orderBy: [{ observedAt: 'desc' }, { createdAt: 'desc' }],
    });
    return rows.map(mapObservation);
  }

  async findBySyncRunId(syncRunId: string): Promise<readonly PersistedIncomeEventObservation[]> {
    const rows = await this.prisma.incomeEventObservationRecord.findMany({
      where: { syncRunId },
      orderBy: [{ createdAt: 'asc' }],
    });
    return rows.map(mapObservation);
  }

  async countByPortfolioId(portfolioId: string): Promise<number> {
    return this.prisma.incomeEventObservationRecord.count({ where: { portfolioId } });
  }
}
