/**
 * APP-23D-R3A — Domestic Historical Evidence Workbench (pure, deterministic).
 *
 * Turns the R3 confidence gaps into operational historical-evidence gaps.
 * It never creates, corrects or infers financial events; it only organizes the
 * already-derived R3 gaps into stable, auditable workbench items.
 */
import { createHash } from 'node:crypto';
import {
  PerformanceGap,
  PerformanceGapCategory,
  PerformanceGapImpact,
  PerformanceGapSeverity,
} from './performance-confidence';

export const PERFORMANCE_GAP_SCOPES = ['PORTFOLIO', 'ASSET', 'TRANSACTION', 'PERIOD'] as const;
export type PerformanceGapScope = (typeof PERFORMANCE_GAP_SCOPES)[number];

export const PERFORMANCE_EVIDENCE_GAP_STATUSES = [
  'OPEN',
  'EVIDENCE_PENDING',
  'EVIDENCE_AVAILABLE',
  'RESOLVED',
] as const;
export type PerformanceEvidenceGapStatus = (typeof PERFORMANCE_EVIDENCE_GAP_STATUSES)[number];

export const PERFORMANCE_EVIDENCE_TYPES = [
  'TRANSACTION',
  'TRANSFER_RECORD',
  'BROKER_STATEMENT',
  'TRADE_CONFIRMATION',
  'CORPORATE_ACTION_NOTICE',
  'CASH_STATEMENT',
  'MARKET_QUOTE',
  'OWNER_CONFIRMATION',
  'OTHER',
] as const;
export type PerformanceEvidenceType = (typeof PERFORMANCE_EVIDENCE_TYPES)[number];

export const PERFORMANCE_EVIDENCE_PRESETS = ['1M', '3M', '6M', 'YTD', '1Y', 'INCEPTION'] as const;
export type PerformanceEvidencePreset = (typeof PERFORMANCE_EVIDENCE_PRESETS)[number];

export const PERFORMANCE_GAP_METRICS = [
  'TWR',
  'XIRR',
  'SERIES',
  'INITIAL_POSITION',
  'COST',
  'PRICE_CONTINUITY',
] as const;
export type PerformanceGapMetric = (typeof PERFORMANCE_GAP_METRICS)[number];

export interface PerformanceEvidenceItem {
  type: PerformanceEvidenceType;
  labelKey: string;
}

export interface PerformanceEvidenceGap {
  /** Deterministic fingerprint (`evg_<16 hex>`), never a random UUID. */
  id: string;
  scope: PerformanceGapScope;
  code: PerformanceGapCategory;
  severity: PerformanceGapSeverity;
  status: PerformanceEvidenceGapStatus;
  titleKey: string;
  descriptionKey: string;
  recommendedActionKey: string;
  fromDate: string;
  toDate: string | null;
  ongoing: boolean;
  affectedAssetIds: string[];
  affectedTickers: string[];
  impactedMetrics: PerformanceGapMetric[];
  affectedPresets: PerformanceEvidencePreset[];
  evidencePresent: PerformanceEvidenceItem[];
  evidenceMissing: PerformanceEvidenceItem[];
  /** All source R3 fingerprints that resolve to this workbench gap. */
  traceIds: string[];
  /** Same as `id`; explicit trace reference for the R3 read model. */
  sourceGapFingerprint: string;
  /**
   * APP-23D-R3B-R3 — when an owner-declared historical cost has been applied,
   * the gap remains OPEN (documentary evidence is still missing) but the
   * operational component is resolved. Never flips the gap to RESOLVED.
   */
  reconstruction?: {
    eventId: string;
    appliedCost: string;
    acquisitionDate: string;
    evidenceStrength: string;
    documentaryStatus: string;
    policyVersion: string;
    recordedAt: string;
  } | null;
}

export interface PerformanceEvidenceGapsSummary {
  open: number;
  blocking: number;
  warning: number;
  info: number;
  evidencePending: number;
  affectedAssets: number;
  affectedPeriods: number;
}

export interface PerformanceEvidenceGapsResult {
  summary: PerformanceEvidenceGapsSummary;
  gaps: PerformanceEvidenceGap[];
}

export interface PerformancePresetGaps {
  preset: PerformanceEvidencePreset;
  gaps: readonly PerformanceGap[];
}

interface GapCatalogEntry {
  status: PerformanceEvidenceGapStatus;
  titleKey: string;
  descriptionKey: string;
  recommendedActionKey: string;
  evidencePresent: PerformanceEvidenceItem[];
  evidenceMissing: PerformanceEvidenceItem[];
  extraMetrics: PerformanceGapMetric[];
}

const CASH_EVIDENCE_MISSING: PerformanceEvidenceItem[] = [
  { type: 'CASH_STATEMENT', labelKey: 'EVIDENCE.CASH_STATEMENT' },
  { type: 'BROKER_STATEMENT', labelKey: 'EVIDENCE.BROKER_STATEMENT' },
];

const CATALOG: Record<PerformanceGapCategory, GapCatalogEntry> = {
  MISSING_EXTERNAL_CASH_FLOWS: {
    status: 'OPEN',
    titleKey: 'EVIDENCE_GAP.MISSING_EXTERNAL_CASH_FLOWS.TITLE',
    descriptionKey: 'EVIDENCE_GAP.MISSING_EXTERNAL_CASH_FLOWS.DESCRIPTION',
    recommendedActionKey: 'EVIDENCE_GAP.MISSING_EXTERNAL_CASH_FLOWS.ACTION',
    evidencePresent: [{ type: 'TRANSACTION', labelKey: 'EVIDENCE.TRANSACTION' }],
    evidenceMissing: CASH_EVIDENCE_MISSING,
    extraMetrics: ['XIRR'],
  },
  UNKNOWN_OPENING_CAPITAL: {
    status: 'OPEN',
    titleKey: 'EVIDENCE_GAP.UNKNOWN_OPENING_CAPITAL.TITLE',
    descriptionKey: 'EVIDENCE_GAP.UNKNOWN_OPENING_CAPITAL.DESCRIPTION',
    recommendedActionKey: 'EVIDENCE_GAP.UNKNOWN_OPENING_CAPITAL.ACTION',
    evidencePresent: [
      { type: 'TRANSACTION', labelKey: 'EVIDENCE.TRANSACTION' },
      { type: 'MARKET_QUOTE', labelKey: 'EVIDENCE.MARKET_QUOTE' },
    ],
    evidenceMissing: [
      { type: 'CASH_STATEMENT', labelKey: 'EVIDENCE.CASH_STATEMENT' },
      { type: 'OWNER_CONFIRMATION', labelKey: 'EVIDENCE.OWNER_CONFIRMATION' },
    ],
    extraMetrics: ['INITIAL_POSITION'],
  },
  TRANSFER_IN_COST_INCOMPLETE: {
    status: 'EVIDENCE_PENDING',
    titleKey: 'EVIDENCE_GAP.TRANSFER_IN_COST_INCOMPLETE.TITLE',
    descriptionKey: 'EVIDENCE_GAP.TRANSFER_IN_COST_INCOMPLETE.DESCRIPTION',
    recommendedActionKey: 'EVIDENCE_GAP.TRANSFER_IN_COST_INCOMPLETE.ACTION',
    evidencePresent: [{ type: 'TRANSFER_RECORD', labelKey: 'EVIDENCE.TRANSFER_RECORD' }],
    evidenceMissing: [
      { type: 'BROKER_STATEMENT', labelKey: 'EVIDENCE.BROKER_STATEMENT' },
      { type: 'TRADE_CONFIRMATION', labelKey: 'EVIDENCE.TRADE_CONFIRMATION' },
    ],
    extraMetrics: ['COST', 'INITIAL_POSITION'],
  },
  INCOMPLETE_OPENING_POSITION_HISTORY: {
    status: 'EVIDENCE_PENDING',
    titleKey: 'EVIDENCE_GAP.INCOMPLETE_OPENING_POSITION_HISTORY.TITLE',
    descriptionKey: 'EVIDENCE_GAP.INCOMPLETE_OPENING_POSITION_HISTORY.DESCRIPTION',
    recommendedActionKey: 'EVIDENCE_GAP.INCOMPLETE_OPENING_POSITION_HISTORY.ACTION',
    evidencePresent: [{ type: 'TRANSACTION', labelKey: 'EVIDENCE.TRANSACTION' }],
    evidenceMissing: [
      { type: 'BROKER_STATEMENT', labelKey: 'EVIDENCE.BROKER_STATEMENT' },
      { type: 'OWNER_CONFIRMATION', labelKey: 'EVIDENCE.OWNER_CONFIRMATION' },
    ],
    extraMetrics: ['COST', 'INITIAL_POSITION'],
  },
  CORPORATE_ACTION_GAP: {
    status: 'EVIDENCE_PENDING',
    titleKey: 'EVIDENCE_GAP.CORPORATE_ACTION_GAP.TITLE',
    descriptionKey: 'EVIDENCE_GAP.CORPORATE_ACTION_GAP.DESCRIPTION',
    recommendedActionKey: 'EVIDENCE_GAP.CORPORATE_ACTION_GAP.ACTION',
    evidencePresent: [{ type: 'MARKET_QUOTE', labelKey: 'EVIDENCE.MARKET_QUOTE' }],
    evidenceMissing: [
      { type: 'CORPORATE_ACTION_NOTICE', labelKey: 'EVIDENCE.CORPORATE_ACTION_NOTICE' },
    ],
    extraMetrics: ['PRICE_CONTINUITY'],
  },
  QUOTE_DISCONTINUITY: {
    status: 'EVIDENCE_PENDING',
    titleKey: 'EVIDENCE_GAP.QUOTE_DISCONTINUITY.TITLE',
    descriptionKey: 'EVIDENCE_GAP.QUOTE_DISCONTINUITY.DESCRIPTION',
    recommendedActionKey: 'EVIDENCE_GAP.QUOTE_DISCONTINUITY.ACTION',
    evidencePresent: [{ type: 'MARKET_QUOTE', labelKey: 'EVIDENCE.MARKET_QUOTE' }],
    evidenceMissing: [{ type: 'MARKET_QUOTE', labelKey: 'EVIDENCE.OFFICIAL_QUOTE_HISTORY' }],
    extraMetrics: ['PRICE_CONTINUITY'],
  },
  MISSING_QUOTE_HISTORY: {
    status: 'OPEN',
    titleKey: 'EVIDENCE_GAP.MISSING_QUOTE_HISTORY.TITLE',
    descriptionKey: 'EVIDENCE_GAP.MISSING_QUOTE_HISTORY.DESCRIPTION',
    recommendedActionKey: 'EVIDENCE_GAP.MISSING_QUOTE_HISTORY.ACTION',
    evidencePresent: [],
    evidenceMissing: [{ type: 'MARKET_QUOTE', labelKey: 'EVIDENCE.OFFICIAL_QUOTE_HISTORY' }],
    extraMetrics: ['PRICE_CONTINUITY'],
  },
  PARTIAL_VALUATION_COVERAGE: {
    status: 'OPEN',
    titleKey: 'EVIDENCE_GAP.PARTIAL_VALUATION_COVERAGE.TITLE',
    descriptionKey: 'EVIDENCE_GAP.PARTIAL_VALUATION_COVERAGE.DESCRIPTION',
    recommendedActionKey: 'EVIDENCE_GAP.PARTIAL_VALUATION_COVERAGE.ACTION',
    evidencePresent: [{ type: 'MARKET_QUOTE', labelKey: 'EVIDENCE.MARKET_QUOTE' }],
    evidenceMissing: [{ type: 'MARKET_QUOTE', labelKey: 'EVIDENCE.OFFICIAL_QUOTE_HISTORY' }],
    extraMetrics: ['SERIES'],
  },
  OTHER: {
    status: 'OPEN',
    titleKey: 'EVIDENCE_GAP.OTHER.TITLE',
    descriptionKey: 'EVIDENCE_GAP.OTHER.DESCRIPTION',
    recommendedActionKey: 'EVIDENCE_GAP.OTHER.ACTION',
    evidencePresent: [],
    evidenceMissing: [{ type: 'OTHER', labelKey: 'EVIDENCE.OTHER' }],
    extraMetrics: [],
  },
};

export function derivePerformanceGapScope(
  gap: Pick<PerformanceGap, 'code' | 'affectedAssetIds'>,
): PerformanceGapScope {
  switch (gap.code) {
    case 'MISSING_EXTERNAL_CASH_FLOWS':
    case 'UNKNOWN_OPENING_CAPITAL':
      return 'PORTFOLIO';
    case 'PARTIAL_VALUATION_COVERAGE':
    case 'OTHER':
      return 'PERIOD';
    default:
      return gap.affectedAssetIds.length > 0 ? 'ASSET' : 'PERIOD';
  }
}

/**
 * Stable gap identity. Asset/portfolio gaps ignore the selected period so the
 * same underlying evidence issue keeps the same ID across presets. Period-scoped
 * gaps include their date range.
 */
export function computePerformanceGapFingerprint(input: {
  code: PerformanceGapCategory;
  scope: PerformanceGapScope;
  affectedAssetIds: readonly string[];
  evidenceFromDate: string;
  evidenceToDate: string | null;
}): string {
  const assets = [...input.affectedAssetIds].sort().join(',');
  const dateScope =
    input.scope === 'PERIOD'
      ? `${input.evidenceFromDate}|${input.evidenceToDate ?? ''}`
      : '';
  const canonical = `${input.code}|${input.scope}|${assets}|${dateScope}`;
  return `evg_${createHash('sha256').update(canonical).digest('hex').slice(0, 16)}`;
}

function impactsToMetrics(impacts: readonly PerformanceGapImpact[]): PerformanceGapMetric[] {
  const out: PerformanceGapMetric[] = [];
  if (impacts.includes('TWR')) out.push('TWR');
  if (impacts.includes('SERIES')) out.push('SERIES');
  if (impacts.includes('OPENING')) out.push('INITIAL_POSITION');
  return out;
}

interface GapAccumulator {
  code: PerformanceGapCategory;
  scope: PerformanceGapScope;
  severity: PerformanceGapSeverity;
  fromDate: string;
  toDate: string | null;
  ongoing: boolean;
  assetIds: Set<string>;
  tickers: Set<string>;
  presets: Set<PerformanceEvidencePreset>;
  metrics: Set<PerformanceGapMetric>;
  traceIds: Set<string>;
}

function normalizeCode(
  gap: PerformanceGap,
  transferAssetIds: ReadonlySet<string>,
): PerformanceGapCategory {
  if (
    gap.code === 'INCOMPLETE_OPENING_POSITION_HISTORY' &&
    gap.affectedAssetIds.length > 0 &&
    gap.affectedAssetIds.every((assetId) => transferAssetIds.has(assetId))
  ) {
    return 'TRANSFER_IN_COST_INCOMPLETE';
  }
  return gap.code;
}

function tickerAt(gap: PerformanceGap, assetId: string): string | null {
  const index = gap.affectedAssetIds.indexOf(assetId);
  if (index < 0) return null;
  return gap.affectedTickers[index] ?? null;
}

function severityRank(severity: PerformanceGapSeverity): number {
  return severity === 'BLOCKING' ? 3 : severity === 'WARNING' ? 2 : 1;
}

function sortWorkbenchGaps(gaps: PerformanceEvidenceGap[]): PerformanceEvidenceGap[] {
  return [...gaps].sort((a, b) => {
    const bySeverity = severityRank(b.severity) - severityRank(a.severity);
    if (bySeverity !== 0) return bySeverity;
    if (a.fromDate !== b.fromDate) return a.fromDate < b.fromDate ? 1 : -1;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });
}

export function buildPerformanceEvidenceGaps(
  perPreset: readonly PerformancePresetGaps[],
): PerformanceEvidenceGapsResult {
  const transferAssetIds = new Set<string>();
  for (const entry of perPreset) {
    for (const gap of entry.gaps) {
      if (gap.code !== 'TRANSFER_IN_COST_INCOMPLETE') continue;
      for (const assetId of gap.affectedAssetIds) transferAssetIds.add(assetId);
    }
  }

  const acc = new Map<string, GapAccumulator>();

  for (const { preset, gaps } of perPreset) {
    for (const gap of gaps) {
      const code = normalizeCode(gap, transferAssetIds);
      const scope = derivePerformanceGapScope({
        code,
        affectedAssetIds: gap.affectedAssetIds,
      });
      const assetScoped = scope === 'ASSET';
      const assets =
        assetScoped && gap.affectedAssetIds.length > 0 ? [...gap.affectedAssetIds] : [null];
      const originalScope = derivePerformanceGapScope(gap);
      const originalAssets =
        originalScope === 'ASSET' && gap.affectedAssetIds.length > 1
          ? [...gap.affectedAssetIds]
          : [null];
      const sourceTraceIds = originalAssets.map((assetId) =>
        computePerformanceGapFingerprint({
          code: gap.code,
          scope: originalScope,
          affectedAssetIds: assetId ? [assetId] : gap.affectedAssetIds,
          evidenceFromDate: gap.evidenceFromDate,
          evidenceToDate: gap.evidenceToDate,
        }),
      );

      for (const assetId of assets) {
        const id = computePerformanceGapFingerprint({
          code,
          scope,
          affectedAssetIds: assetId ? [assetId] : [],
          evidenceFromDate: gap.evidenceFromDate,
          evidenceToDate: gap.evidenceToDate,
        });
        const existing = acc.get(id);
        const fromDate = scope === 'PERIOD' ? gap.fromDate : gap.evidenceFromDate;
        const toDate = scope === 'PERIOD' ? gap.toDate : gap.evidenceToDate;
        const metrics = [
          ...impactsToMetrics(gap.impacts),
          ...CATALOG[code].extraMetrics,
        ] as PerformanceGapMetric[];
        if (!existing) {
          acc.set(id, {
            code,
            scope,
            severity: gap.severity,
            fromDate,
            toDate,
            ongoing: gap.ongoing,
            assetIds: new Set(assetId ? [assetId] : []),
            tickers: new Set(
              assetId
                ? [tickerAt(gap, assetId)].filter((ticker): ticker is string => Boolean(ticker))
                : [],
            ),
            presets: new Set([preset]),
            metrics: new Set(metrics),
            traceIds: new Set(sourceTraceIds),
          });
          continue;
        }
        if (severityRank(gap.severity) > severityRank(existing.severity)) {
          existing.severity = gap.severity;
        }
        if (fromDate < existing.fromDate) existing.fromDate = fromDate;
        if (existing.toDate !== null && toDate !== null) {
          if (toDate > existing.toDate) existing.toDate = toDate;
        } else if (toDate === null) {
          existing.toDate = null;
        }
        existing.ongoing = existing.ongoing || gap.ongoing;
        for (const metric of metrics) existing.metrics.add(metric);
        for (const traceId of sourceTraceIds) existing.traceIds.add(traceId);
        for (const asset of gap.affectedAssetIds) {
          if (assetId && asset !== assetId) continue;
          existing.assetIds.add(asset);
        }
        if (assetId) {
          const ticker = tickerAt(gap, assetId);
          if (ticker) existing.tickers.add(ticker);
        } else {
          for (const ticker of gap.affectedTickers) {
            if (ticker) existing.tickers.add(ticker);
          }
        }
        existing.presets.add(preset);
      }
    }
  }

  const gaps: PerformanceEvidenceGap[] = Array.from(acc.entries()).map(([id, entry]) => {
    const catalog = CATALOG[entry.code];
    return {
      id,
      scope: entry.scope,
      code: entry.code,
      severity: entry.severity,
      status: catalog.status,
      titleKey: catalog.titleKey,
      descriptionKey: catalog.descriptionKey,
      recommendedActionKey: catalog.recommendedActionKey,
      fromDate: entry.fromDate,
      toDate: entry.toDate,
      ongoing: entry.ongoing,
      affectedAssetIds: [...entry.assetIds].sort(),
      affectedTickers: [...entry.tickers].sort(),
      impactedMetrics: PERFORMANCE_GAP_METRICS.filter((metric) => entry.metrics.has(metric)),
      affectedPresets: PERFORMANCE_EVIDENCE_PRESETS.filter((preset) =>
        entry.presets.has(preset),
      ),
      evidencePresent: catalog.evidencePresent,
      evidenceMissing: catalog.evidenceMissing,
      traceIds: [...entry.traceIds].sort(),
      sourceGapFingerprint: id,
    };
  });

  const sorted = sortWorkbenchGaps(gaps);
  const assetIds = new Set<string>();
  const presets = new Set<PerformanceEvidencePreset>();
  for (const gap of sorted) {
    for (const assetId of gap.affectedAssetIds) assetIds.add(assetId);
    for (const preset of gap.affectedPresets) presets.add(preset);
  }

  const summary: PerformanceEvidenceGapsSummary = {
    open: sorted.filter((gap) => gap.status !== 'RESOLVED').length,
    blocking: sorted.filter((gap) => gap.severity === 'BLOCKING').length,
    warning: sorted.filter((gap) => gap.severity === 'WARNING').length,
    info: sorted.filter((gap) => gap.severity === 'INFO').length,
    evidencePending: sorted.filter((gap) => gap.status === 'EVIDENCE_PENDING').length,
    affectedAssets: assetIds.size,
    affectedPeriods: presets.size,
  };

  return { summary, gaps: sorted };
}
