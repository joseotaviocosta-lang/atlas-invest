import { Inject, Injectable, Optional, BadRequestException } from '@nestjs/common';
import { EntityNotFoundError } from '@atlas/database';
import type {
  IAssetRepository,
  IAssetTaxonomyClassificationRepository,
  IIncomeEventObservationRepository,
  IIncomeEventRevisionRepository,
  IMarketQuoteRepository,
  IPortfolioRepository,
  ITransactionRepository,
} from '@atlas/database';
import { Currency, LocalDate, Money, Quantity, type IncomeTransaction, type Transaction } from '@atlas/domain';
import { replayPortfolio } from '@atlas/portfolio-engine';
import {
  aggregateIncomeHistoryTotals,
  aggregatePortfolioIncome,
  buildIncomeAnalytics,
  buildTaxonomyPreview,
  buildIncomeCoverageMatrix,
  buildPassiveIncomeProjection,
  runReinvestmentSimulation,
  evaluateFinancialGoal,
  compareGoalScenarios,
  validateFinancialGoal,
  type ExternalIncomeEventInput,
  type FinancialGoal,
  type SimulationAssumptions,
  type SimulationAssetState,
  type ProjectionAssetInput,
  type ProjectionEventInput,
  type TaxonomyPreviewItem,
  buildPortfolioEconomicSnapshot,
  type AssetEconomicInput,
  type PortfolioEconomicSnapshot,
  deriveSourceCoverageRangesFromEvents,
  filterAndPaginateIncomeHistory,
  matchesIncomeHistoryFilter,
  projectCanonicalIncomeEvents,
  type CanonicalIncomeEvent,
  type IncomeAnalytics,
  type IncomeEventRevisionInput,
  type IncomeHistoryFilter,
  type IncomeHistoryPage,
  type IncomeHistoryTotals,
  type LegacyPaidIncomeTransactionInput,
  type PortfolioIncomeAggregation,
} from '@atlas/income-engine';
import {
  buildIncomeAnalyticsWorkbook,
  buildIncomeHistoryWorkbook,
  type IncomeHistoryExportBucket,
  type IncomeHistoryExportRow,
} from '@atlas/import-engine';
import {
  ASSET_REPOSITORY,
  ASSET_TAXONOMY_CLASSIFICATION_REPOSITORY,
  INCOME_EVENT_OBSERVATION_REPOSITORY,
  INCOME_EVENT_REVISION_REPOSITORY,
  MARKET_QUOTE_REPOSITORY,
  PORTFOLIO_REPOSITORY,
  TRANSACTION_REPOSITORY,
} from '../../database/tokens';

/**
 * APP-26H-R2 — authoritative taxonomy audit proposals (evidence in
 * hv-logs/app-26h-r1-r2 / report APP_26H_R2_*). Analytical dimension only:
 * catalog `type` (consumed by fiscal identity rules) is NOT changed here.
 */
const TAXONOMY_PROPOSALS_BY_TICKER: Readonly<Record<string, {
  readonly proposedClass: string;
  readonly quality: string;
  readonly regulatoryCategory: string | null;
  readonly legalNature: string | null;
  readonly strategy: string | null;
  readonly rationale: string;
  readonly evidenceRefs: readonly { sourceId: string; sourceType: string; entity: string; url: string; title: string; accessedAt: string; fieldProven: string; excerpt: string; limitation: string | null }[];
}>> = {
  SNAG11: {
    proposedClass: 'FIAGRO',
    quality: 'PROPOSED',
    regulatoryCategory: 'FIAGRO (RCVM 175 Anexo VI)',
    legalNature: 'Fundo de investimento imobiliário (condomínio fechado)',
    strategy: 'Cadeia do agro: CRAs, LCAs e participações',
    rationale: 'B3 lista o instrumento como FIAGRO (nome de pregão FIAGRO SUNO) e o administrador denomina o fundo SUNO AGRO FIAGRO IMOBILIÁRIO; categoria regulatória FIAGRO confirmada, vigência da transição não comprovada.',
    evidenceRefs: [
      { sourceId: 'B3-SNAG11', sourceType: 'B3_LISTED_FUND_PAGE', entity: 'B3', url: 'https://sistemaswebb3-listados.b3.com.br/fundsListedPage/funds-main/7855/SNAG/FIAGRO/funds-details', title: 'SUNO AGRO FIAGRO IMOBILIÁRIO', accessedAt: '2026-12-21', fieldProven: 'ECONOMIC_CLASS+REGULATORY_CATEGORY', excerpt: 'Tipo FIAGRO; Nome do Pregão FIAGRO SUNO; CNPJ 28.152.777/0001-90', limitation: 'Domicílio/administrador atual não assertado nesta fase' },
      { sourceId: 'SUNO-SNAG11', sourceType: 'ADMINISTRATOR_PAGE', entity: 'Suno Asset', url: 'https://sunoasset.com.br/fundos/snag11', title: 'SNAG11', accessedAt: '2026-12-21', fieldProven: 'LEGAL_NAME+STRATEGY', excerpt: 'SUNO AGRO FIAGRO IMOBILIÁRIO; veículo amplo com renda de CRAs, LCAs e participações no agro', limitation: null },
    ],
  },
  SNFZ11: {
    proposedClass: 'FIAGRO',
    quality: 'PROPOSED',
    regulatoryCategory: 'FIAGRO (RCVM 175 Anexo VI)',
    legalNature: 'Fundo de investimento imobiliário (condomínio fechado)',
    strategy: 'Terras produtivas e arrendamento rural',
    rationale: 'Denominação oficial SUNO FAZENDAS FIAGRO – IMOBILIÁRIO (CNPJ 53.313.475/0001-02) e prospecto B3 com Tipo ANBIMA FIAGRO FII.',
    evidenceRefs: [
      { sourceId: 'B3-SNFZ11-PROSPECTO', sourceType: 'B3_PROSPECTUS', entity: 'B3/Suno Fazendas', url: 'https://b3.com.br/data/files/90/D6/35/5D/F026E810D34843E8AC094EA8/Prospecto%20Definitivo%20-%20Suno%20Fazendas%20-%201%20Emissao.pdf', title: 'Prospecto Definitivo - Suno Fazendas - 1 Emissão', accessedAt: '2026-12-21', fieldProven: 'ECONOMIC_CLASS+LEGAL_NAME', excerpt: 'SUNO FAZENDAS FIAGRO – IMOBILIÁRIO; Código de negociação SNFZ11; Tipo ANBIMA: FIAGRO FII', limitation: null },
    ],
  },
  SNID11: {
    proposedClass: 'FI_INFRA',
    quality: 'PROPOSED',
    regulatoryCategory: 'FI-INFRA (debêntures incentivadas de infraestrutura)',
    legalNature: 'Fundo de investimento em cotas de fundos incentivados de investimento em infraestrutura renda fixa',
    strategy: 'Crédito: debêntures incentivadas de energia, saneamento e telecom',
    rationale: 'APP-26H-R2-HV01/HV03: evidência sustenta classe ANALÍTICA independente FI_INFRA (fundo de infraestrutura de debêntures incentivadas, não FIAGRO nem FII imobiliário típico); dimensão fiscal e assets.type permanecem inalterados.',
    evidenceRefs: [
      { sourceId: 'SUNO-SNID11', sourceType: 'MANAGER_PAGE', entity: 'Suno Asset', url: 'https://lp.suno.com.br/asset/snid11/', title: 'SNID11 FI-Infra', accessedAt: '2026-12-21', fieldProven: 'REGULATORY_CATEGORY+STRATEGY', excerpt: 'FI-Infra da Suno Asset: 49 debêntures de infraestrutura; CNPJ 48.969.881/0001-80', limitation: 'Administrador atual pode ter mudado desde o regulamento de 2023 (BTG)' },
    ],
  },
  SNEL11: {
    proposedClass: 'FII',
    quality: 'AUTHORITATIVE_CONFIRMED',
    regulatoryCategory: 'FII (RCVM 175 Anexo I)',
    legalNature: 'Fundo de investimento imobiliário (condomínio fechado)',
    strategy: 'Energias limpas (solar/eólica e ativos correlatos)',
    rationale: 'Regulamento oficial denomina SUNO ENERGIAS LIMPAS FUNDO DE INVESTIMENTO IMOBILIÁRIO (CNPJ 43.741.171/0001-84) e descreve FII; nenhuma alteração necessária.',
    evidenceRefs: [
      { sourceId: 'SNEL11-REG', sourceType: 'FUND_REGULATION', entity: 'Suno Energias Limpas FII', url: 'https://suno.com.br/asset/wp-content/uploads/2022/11/Regulamento-SNEL11-1.pdf', title: 'Regulamento SNEL11', accessedAt: '2026-12-21', fieldProven: 'ECONOMIC_CLASS+LEGAL_NATURE', excerpt: 'fundo de investimento imobiliário (FII) constituído sob a forma de condomínio fechado', limitation: 'Regulamento consolidado posterior existe (2024/2026); denominação FII mantida' },
    ],
  },
};

function proposalByAssetId(
  tickerByAssetId: ReadonlyMap<string, string>,
): Map<string, { proposedClass: string; quality: string }> {
  const map = new Map<string, { proposedClass: string; quality: string }>();
  for (const [assetId, ticker] of tickerByAssetId) {
    const p = TAXONOMY_PROPOSALS_BY_TICKER[ticker?.toUpperCase() ?? ''];
    if (p) map.set(assetId, { proposedClass: p.proposedClass, quality: p.quality });
  }
  return map;
}

function todayCivilString(now: Date = new Date()): string {
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${m}-${d}`;
}

function validateCivilDate(raw: string, label: string): string {
  try {
    LocalDate.from(raw);
    return raw;
  } catch {
    throw new BadRequestException({
      code: 'VALIDATION.INVALID_INPUT',
      message: `Invalid ${label} '${raw}'. Expected valid calendar date YYYY-MM-DD.`,
    });
  }
}

function toLegacyPaidIncome(tx: Transaction): LegacyPaidIncomeTransactionInput | null {
  if (tx.type !== 'DIVIDEND' && tx.type !== 'JCP' && tx.type !== 'FII_INCOME') {
    return null;
  }
  const inc = tx as IncomeTransaction;
  return {
    transactionId: String(inc.id),
    portfolioId: String(inc.portfolioId),
    accountId: String(inc.accountId),
    assetId: String(inc.assetId),
    type: inc.type,
    tradeDate: inc.tradeDate.toString(),
    settlementDate: inc.settlementDate ? inc.settlementDate.toString() : null,
    grossAmount: inc.amount.amount,
    withholdingTax: inc.taxes ? inc.taxes.amount : null,
    currency: inc.currency,
    source: inc.source,
    provider: inc.provider ?? null,
    externalId: inc.externalId ?? null,
    createdAt: inc.createdAt instanceof Date ? inc.createdAt.toISOString() : String(inc.createdAt),
  };
}

/**
 * APP-26B — Read-only Canonical Income Foundation Use Case.
 *
 * Loads append-only `income_event_revisions` + legacy paid ledger income transactions
 * (`DIVIDEND`, `JCP`, `FII_INCOME`), projects canonical state with zero double count,
 * and computes all read models through the single shared `@atlas/income-engine`.
 *
 * STRICTLY READ-ONLY: zero writes, zero provider calls.
 */
@Injectable()
export class GetCanonicalIncomeUseCase {
  constructor(
    @Inject(PORTFOLIO_REPOSITORY)
    private readonly portfolios: IPortfolioRepository,
    @Inject(TRANSACTION_REPOSITORY)
    private readonly transactions: ITransactionRepository,
    @Inject(INCOME_EVENT_REVISION_REPOSITORY)
    private readonly incomeRevisions: IIncomeEventRevisionRepository,
    @Inject(ASSET_REPOSITORY)
    private readonly assets: IAssetRepository,
    // APP-26G — persisted quotes only (read-only; never triggers external fetch).
    @Optional()
    @Inject(MARKET_QUOTE_REPOSITORY)
    private readonly marketQuotes?: IMarketQuoteRepository,
    // APP-26H-R2-R1-B — applied analytical taxonomy (optional; schema<67 -> legacy fallback).
    @Optional()
    @Inject(ASSET_TAXONOMY_CLASSIFICATION_REPOSITORY)
    private readonly taxonomyClassifications?: IAssetTaxonomyClassificationRepository,
    // APP-26H-R3 — append-only provider observations (read-only coverage input).
    @Optional()
    @Inject(INCOME_EVENT_OBSERVATION_REPOSITORY)
    private readonly incomeObservations?: IIncomeEventObservationRepository,
  ) {}

  /** Applied analytical class overlay (fail-soft to catalog legacy on any error). */
  private async appliedAnalyticalByAsset(
    assetIds: readonly string[],
  ): Promise<Map<string, string>> {
    const map = new Map<string, string>();
    if (!this.taxonomyClassifications || assetIds.length === 0) return map;
    try {
      const rows = await this.taxonomyClassifications.findActive(assetIds, 'ANALYTICAL_CLASSIFICATION');
      for (const r of rows) map.set(r.assetId, r.value);
    } catch {
      // schema < 67 (table absent) — legacy fallback, never an error to readers
    }
    return map;
  }

  private async loadCanonicalData(
    portfolioId: string,
    userId: string,
    opts?: { readonly asOfDate?: string },
  ): Promise<{
    readonly events: readonly CanonicalIncomeEvent[];
    readonly assetClassById: ReadonlyMap<string, string>;
    readonly openAssetIds: ReadonlySet<string> | null;
    readonly economicBaseByAssetId: ReadonlyMap<string, Omit<AssetEconomicInput, 'quote'>>;
    readonly tickerByAssetId: ReadonlyMap<string, string>;
    /** APP-26H-R1/R01 — canonical catalog currency per asset (scope-independent). */
    readonly currencyByAssetId: ReadonlyMap<string, string>;
  }> {
    const portfolio = userId
      ? await this.portfolios.findByIdAndUserId(portfolioId, userId)
      : await this.portfolios.findById(portfolioId);
    if (!portfolio) {
      throw new EntityNotFoundError('Portfolio', portfolioId);
    }

    const [revisions, ledger] = await Promise.all([
      this.incomeRevisions.findByPortfolioId(portfolioId),
      this.transactions.findByPortfolioId(portfolioId),
    ]);

    const legacyPaid = ledger
      .map(toLegacyPaidIncome)
      .filter((r): r is LegacyPaidIncomeTransactionInput => r !== null);

    // APP-26H/H02 fix: replay first so open positions WITHOUT income rows also
    // resolve ticker/class from the canonical catalog (single findByIds call).
    let replayedState: ReturnType<typeof replayPortfolio>['state'] | null = null;
    try {
      // APP-26H-R1-HV01/HV06 — historical economic snapshots replay as-of the
      // reference date so quantities are coherent with that date (never the
      // current position multiplied by a historical price).
      replayedState = replayPortfolio({
        portfolioId,
        transactions: ledger,
        ...(opts?.asOfDate ? { asOfDate: opts.asOfDate } : {}),
      }).state;
    } catch {
      replayedState = null;
    }

    const assetIds = [
      ...new Set([
        ...revisions.map((r) => r.assetId),
        ...legacyPaid.map((l) => l.assetId),
        ...(replayedState ? [...replayedState.assets.keys()] : []),
      ]),
    ];
    const assetMetas = assetIds.length > 0 ? await this.assets.findByIds(assetIds) : [];
    const tickerByAssetId = new Map(assetMetas.map((a) => [String(a.id), a.ticker]));
    const assetClassById = new Map(assetMetas.map((a) => [String(a.id), a.type]));
    const currencyByAssetId = new Map(assetMetas.map((a) => [String(a.id), String(a.currency)]));

    const revisionInputs: IncomeEventRevisionInput[] = revisions.map((r) => ({
      id: r.id,
      portfolioId: r.portfolioId,
      accountId: r.accountId,
      assetId: r.assetId,
      ticker: tickerByAssetId.get(r.assetId) ?? null,
      identityKey: r.identityKey,
      revisionNumber: r.revisionNumber,
      incomeType: r.incomeType,
      status: r.status,
      currency: r.currency,
      declaredDate: r.declaredDate,
      recordDate: r.recordDate,
      exDate: r.exDate,
      paymentDate: r.paymentDate,
      eligibleQuantity: r.eligibleQuantity,
      amountPerUnit: r.amountPerUnit,
      grossAmount: r.grossAmount,
      withholdingTax: r.withholdingTax,
      netAmount: r.netAmount,
      paidTransactionId: r.paidTransactionId,
      provenance: {
        sourceType: r.sourceType,
        sourceName: r.sourceName,
        sourceReference: r.sourceReference,
        externalId: r.externalId,
        observedAt: r.observedAt,
        metadata: r.metadata,
      },
      createdAt: r.createdAt,
    }));

    const events = projectCanonicalIncomeEvents({
      revisions: revisionInputs,
      legacyPaidTransactions: legacyPaid,
      tickerByAssetId,
    });
    // APP-26F-HV01-R1/F04 + APP-26G — canonical positions/costs via deterministic
    // replay computed above (fail-closed to UNKNOWN on any replay error).
    let openAssetIds: ReadonlySet<string> | null = null;
    const economicBaseByAssetId = new Map<string, Omit<AssetEconomicInput, 'quote'>>();
    try {
      if (!replayedState) throw new Error('replay unavailable');
      const replayed = { state: replayedState };
      openAssetIds = new Set(replayed.state.assets.keys());
      const corpByAsset = new Map<string, AssetEconomicInput['corporateEvents'][number][]>();
      for (const tx of ledger) {
        if (tx.type !== 'SPLIT' && tx.type !== 'REVERSE_SPLIT' && tx.type !== 'BONUS') continue;
        const assetKey = String(tx.assetId);
        const factor = (tx as { factor?: { value?: string } }).factor?.value ?? null;
        const arr = corpByAsset.get(assetKey) ?? [];
        arr.push({
          tradeDate: tx.tradeDate.toString(),
          kind: tx.type as 'SPLIT' | 'REVERSE_SPLIT' | 'BONUS',
          factor,
        });
        corpByAsset.set(assetKey, arr);
      }
      for (const [assetKey, st] of replayed.state.assets.entries()) {
        economicBaseByAssetId.set(assetKey, {
          quantityNow: st.quantity.value,
          averageCost: st.averageCost?.amount ?? null,
          totalCost: st.totalCost?.amount ?? null,
          costCurrency: st.currency ? String(st.currency) : null,
          assetCurrency: currencyByAssetId.get(assetKey) ?? (st.currency ? String(st.currency) : null),
          costStatus: st.costBasisStatus === 'KNOWN' ? 'KNOWN' : 'INCOMPLETE',
          corporateEvents: corpByAsset.get(assetKey) ?? [],
        });
      }
      // Assets with corporate events but no current position still need corp history
      for (const [assetKey, evts] of corpByAsset.entries()) {
        if (!economicBaseByAssetId.has(assetKey)) {
          economicBaseByAssetId.set(assetKey, {
            quantityNow: null,
            averageCost: null,
            totalCost: null,
            costCurrency: null,
            assetCurrency: currencyByAssetId.get(assetKey) ?? null,
            costStatus: null,
            corporateEvents: evts,
          });
        }
      }
    } catch {
      openAssetIds = null;
    }

    // APP-26H-R1-HV01/HV07 — economic-unit bridge: for each TTM-received event,
    // the source eligibleQuantity (at record date) must equal the canonical
    // ledger quantity held at that date. Any proven mismatch without a
    // persisted corporate bridge marks the asset UNPROVEN (DY/YoC fail-closed
    // in the engine; received income itself remains valid).
    if (opts?.asOfDate) {
      try {
        const refMonth = opts.asOfDate.slice(0, 7);
        const idx = Number(refMonth.slice(0, 4)) * 12 + Number(refMonth.slice(5, 7)) - 1 - 11;
        const startYm = `${String(Math.floor(idx / 12)).padStart(4, '0')}-${String((idx % 12) + 1).padStart(2, '0')}`;
        const ttm = events.filter(
          (e) =>
            e.productStatus === 'RECEIVED' &&
            e.paymentDate !== null &&
            e.paymentDate <= opts.asOfDate! &&
            e.paymentDate.slice(0, 7) >= startYm &&
            e.paymentDate.slice(0, 7) <= refMonth &&
            e.eligibleQuantity !== null,
        );
        const stateByDate = new Map<string, ReturnType<typeof replayPortfolio>['state']>();
        const qtyAt = (date: string, assetId: string): string | null => {
          let st = stateByDate.get(date);
          if (!st) {
            st = replayPortfolio({ portfolioId, transactions: ledger, asOfDate: date }).state;
            stateByDate.set(date, st);
          }
          const held = st.assets.get(assetId as never);
          return held ? held.quantity.value : null;
        };
        // Refined scale detector (audited against live data): additive gaps
        // (eligible = canonical + constant) indicate unrecorded lots, NOT a
        // unit problem, and must not block DY. UNPROVEN requires exact integer
        // scale evidence: eligible == canonical * k (integer k>=2) at EVERY
        // TTM event, with a single invariant eligibleQuantity while canonical
        // quantity varies — the signature of a different economic unit
        // (e.g. FESA4: eligible stays 1200 while canonical goes 300 -> 600).
        // Assets with any persisted SPLIT/REVERSE_SPLIT are handled by the
        // engine's corporate adjustment path and are never flagged here.
        const hasPersistedSplit = new Set(
          ledger
            .filter((tx) => tx.type === 'SPLIT' || tx.type === 'REVERSE_SPLIT')
            .map((tx) => String((tx as { assetId?: unknown }).assetId)),
        );
        const byAsset = new Map<string, { eligible: string; canonical: string }[]>();
        for (const e of ttm) {
          if (hasPersistedSplit.has(e.assetId)) continue;
          const d = e.recordDate ?? e.paymentDate!;
          const canonicalQty = qtyAt(d, e.assetId);
          if (canonicalQty === null || Quantity.from(canonicalQty).isZero()) continue;
          const arr = byAsset.get(e.assetId) ?? [];
          arr.push({ eligible: e.eligibleQuantity!, canonical: canonicalQty });
          byAsset.set(e.assetId, arr);
        }
        const unproven = new Set<string>();
        for (const [assetId, pairs] of byAsset) {
          if (pairs.length === 0) continue;
          const distinctEligible = new Set(pairs.map((p) => Quantity.from(p.eligible).value));
          if (distinctEligible.size !== 1) continue;
          const scaled = pairs.every((p) => {
            const eq = Quantity.from(p.eligible);
            const cq = Quantity.from(p.canonical);
            if (eq.equals(cq)) return false;
            // exact integer ratio >= 2: eligible / canonical is integral
            const ratio = eq.divide(cq).value;
            return /^-?\d+$/.test(ratio) && Number(ratio) >= 2;
          });
          if (scaled) unproven.add(assetId);
        }
        if (unproven.size > 0) {
          for (const assetId of unproven) {
            const base = economicBaseByAssetId.get(assetId);
            if (base) {
              economicBaseByAssetId.set(assetId, { ...base, economicUnitCompatibility: 'UNPROVEN' });
            }
          }
        }
      } catch {
        // Bridge computation failure must not fabricate eligibility: mark all
        // TTM-received assets with eligible quantities as UNPROVEN.
        try {
          for (const [assetId, base] of [...economicBaseByAssetId.entries()]) {
            if (events.some((e) => e.assetId === assetId && e.productStatus === 'RECEIVED' && e.eligibleQuantity !== null)) {
              economicBaseByAssetId.set(assetId, { ...base, economicUnitCompatibility: 'UNPROVEN' });
            }
          }
        } catch { /* keep defaults */ }
      }
    }
    return { events, assetClassById, openAssetIds, economicBaseByAssetId, tickerByAssetId, currencyByAssetId };
  }

  private async loadCanonicalEvents(
    portfolioId: string,
    userId: string,
  ): Promise<readonly CanonicalIncomeEvent[]> {
    return (await this.loadCanonicalData(portfolioId, userId)).events;
  }

  async getAggregation(params: {
    readonly portfolioId: string;
    readonly userId: string;
    readonly currency?: string;
    readonly referenceDate?: string;
    readonly year?: number;
    readonly accountId?: string;
  }): Promise<PortfolioIncomeAggregation> {
    const refDate = params.referenceDate
      ? validateCivilDate(params.referenceDate, 'referenceDate')
      : todayCivilString();
    const scopeCurrency = (params.currency ?? 'BRL').toUpperCase() as Currency;
    const events = await this.loadCanonicalEvents(params.portfolioId, params.userId);

    const sourceCoverageRanges = deriveSourceCoverageRangesFromEvents(events, scopeCurrency);

    return aggregatePortfolioIncome({
      events,
      referenceDate: refDate,
      year: params.year,
      scopeCurrency,
      accountId: params.accountId,
      sourceCoverageRanges,
    });
  }

  async getHistory(params: {
    readonly portfolioId: string;
    readonly userId: string;
    readonly filter: IncomeHistoryFilter;
  }): Promise<IncomeHistoryPage> {
    validateHistoryRange(params.filter);
    const events = await this.loadCanonicalEvents(params.portfolioId, params.userId);
    return filterAndPaginateIncomeHistory(events, params.filter);
  }

  /** APP-26E-HV01-R2 — canonical totals over the full filtered set. */
  async getHistoryTotals(params: {
    readonly portfolioId: string;
    readonly userId: string;
    readonly filter: IncomeHistoryFilter;
    readonly referenceDate?: string;
  }): Promise<IncomeHistoryTotals> {
    validateHistoryRange(params.filter);
    const refDate = params.referenceDate
      ? validateCivilDate(params.referenceDate, 'referenceDate')
      : todayCivilString();
    const events = await this.loadCanonicalEvents(params.portfolioId, params.userId);
    return aggregateIncomeHistoryTotals(events, params.filter, refDate);
  }

  /**
   * APP-26E-HV01-R2 — XLSX export of the full filtered canonical history.
   * Gross is emitted as null (blank) for undiscriminated sources: XP_FILE
   * provisioned values and B3_FILE JCP net-credited rows (withholdingTax
   * null + source semantics "without separate IRRF column"). Net is the
   * informed value. No candidates, no secrets, no internal payloads.
   */
  async exportHistoryXlsx(params: {
    readonly portfolioId: string;
    readonly userId: string;
    readonly portfolioName: string | null;
    readonly filter: IncomeHistoryFilter;
    readonly referenceDate?: string;
    readonly generatedAt: string;
  }): Promise<Buffer> {
    validateHistoryRange(params.filter);
    const refDate = params.referenceDate
      ? validateCivilDate(params.referenceDate, 'referenceDate')
      : todayCivilString();
    const events = await this.loadCanonicalEvents(params.portfolioId, params.userId);
    const portfolio =
      (await this.portfolios.findByIdAndUserId(params.portfolioId, params.userId)) ??
      (await this.portfolios.findById(params.portfolioId));
    const totals = aggregateIncomeHistoryTotals(events, params.filter, refDate);
    const filtered = events
      .filter((e) => matchesIncomeHistoryFilter(e, params.filter))
      .filter((e) => e.currency === totals.currency)
      .sort((a, b) => {
        const da = a.paymentDate ?? '9999-99-99';
        const db = b.paymentDate ?? '9999-99-99';
        if (da !== db) return db.localeCompare(da);
        return a.identityKey.localeCompare(b.identityKey);
      });

    const typeLabel = (t: string): string =>
      t === 'DIVIDEND' ? 'Dividendos' : t === 'JCP' ? 'Juros sobre capital próprio' : t === 'FII_INCOME' ? 'Rendimentos de FII' : 'Outros';
    const statusLabel = (e: CanonicalIncomeEvent): string => {
      if (e.productStatus === 'RECEIVED') return 'Recebido';
      if (e.paymentDate === null) return 'Direito adquirido (sem data definida)';
      return e.paymentDate >= refDate ? 'A receber' : 'Recebimento não confirmado';
    };
    const isUndiscriminated = (e: CanonicalIncomeEvent): boolean =>
      e.withholdingTax === null &&
      (e.provenance.sourceType === 'XP_FILE' ||
        (e.provenance.sourceType === 'B3_FILE' && e.incomeType === 'JCP'));

    const rows: IncomeHistoryExportRow[] = filtered.map((e) => ({
      ticker: e.ticker,
      incomeTypeLabel: typeLabel(e.incomeType),
      recordDate: e.recordDate,
      paymentDate: e.paymentDate,
      eligibleQuantity: e.eligibleQuantity,
      amountPerUnit: e.amountPerUnit,
      grossAmount: isUndiscriminated(e) ? null : e.grossAmount,
      withholdingTax: e.withholdingTax,
      netAmount: e.netAmount,
      currency: e.currency,
      sourceLabel: `${e.provenance.sourceType} — ${e.provenance.sourceName}`,
      statusLabel: statusLabel(e),
      sourceReference: e.provenance.sourceReference ?? null,
    }));

    const bucket = (label: string, b: IncomeHistoryTotals['received']): IncomeHistoryExportBucket => ({
      label,
      netTotal: b.netTotal,
      grossKnownTotal: b.grossKnownTotal,
      eventCount: b.eventCount,
      undiscriminatedCount: b.undiscriminatedCount,
    });

    const f = params.filter;
    const filterDescription = [
      f.ticker ? `Ativo contém "${f.ticker}"` : null,
      f.incomeType ? `Tipo ${f.incomeType}` : null,
      f.status && f.status !== 'ALL' ? `Situação ${f.status}` : null,
      f.year !== undefined ? `Ano ${f.year}` : null,
      f.from || f.to ? `Pagamento entre ${f.from ?? '…'} e ${f.to ?? '…'}` : null,
    ]
      .filter(Boolean)
      .join('; ') || 'Sem filtros (moeda BRL)';

    return buildIncomeHistoryWorkbook({
      portfolioName: portfolio?.name ?? params.portfolioName,
      generatedAt: params.generatedAt,
      referenceDate: refDate,
      currency: totals.currency,
      filterDescription,
      filteredCount: totals.filteredCount,
      excludedForeignEventsCount: totals.excludedForeignEventsCount,
      buckets: [
        bucket('Recebido', totals.received),
        bucket('A receber (pagamentos futuros)', totals.provisionedFuture),
        bucket('Recebimento não confirmado (data prevista transcorrida)', totals.provisionedPastDueUnconfirmed),
        bucket('Sem data definida', totals.provisionedNoDate),
      ],
      rows,
    });
  }

  /**
   * APP-26F — read-only analytics projection over canonical events.
   * Effective period start for preset `all` is clamped to the earliest
   * received payment month in scope (no fabricated empty history).
   * Yield indicators fail closed (see buildIncomeAnalytics returns).
   */
  async getAnalytics(params: IncomeAnalyticsParams): Promise<IncomeAnalytics> {
    const referenceDate = params.referenceDate
      ? validateCivilDate(params.referenceDate, 'referenceDate')
      : todayCivilString();
    const scopeCurrency = (params.currency ?? 'BRL').toUpperCase();
    const { periodFrom, periodTo } = resolveAnalyticsPeriod(params, referenceDate);
    const { events, assetClassById, openAssetIds } = await this.loadCanonicalData(params.portfolioId, params.userId);
    const goalMonthlyNet = validateDecimalParam(params.goalMonthlyNet, 'goalMonthlyNet');
    if (goalMonthlyNet !== null && !Money.from(goalMonthlyNet, params.currency?.toUpperCase() as Currency).isPositive()) {
      throw new BadRequestException({
        code: 'VALIDATION.INVALID_INPUT',
        message: 'Invalid goalMonthlyNet: goal must be a positive decimal.',
      });
    }
    const hypotheticalRatePercent = validateDecimalParam(params.hypotheticalRatePercent, 'hypotheticalRatePercent');
    if (hypotheticalRatePercent !== null && hypotheticalRatePercent.startsWith('-')) {
      throw new BadRequestException({
        code: 'VALIDATION.INVALID_INPUT',
        message: 'Invalid hypotheticalRatePercent: rate cannot be negative.',
      });
    }

    let effectiveFrom = periodFrom;
    if ((params.preset ?? 'currentYear') === 'all') {
      const receivedDates = events
        .filter((e) => e.productStatus === 'RECEIVED' && e.currency === scopeCurrency && e.paymentDate !== null)
        .map((e) => e.paymentDate!);
      if (receivedDates.length > 0) {
        receivedDates.sort();
        effectiveFrom = `${receivedDates[0]!.slice(0, 7)}-01`;
      }
    }
    const monthsSpan =
      (Number(periodTo.slice(0, 4)) - Number(effectiveFrom.slice(0, 4))) * 12 +
      (Number(periodTo.slice(5, 7)) - Number(effectiveFrom.slice(5, 7)));
    if (monthsSpan > 240) {
      throw new BadRequestException({
        code: 'VALIDATION.INVALID_INPUT',
        message: 'Analytics period exceeds 240 months.',
      });
    }

    return buildIncomeAnalytics({
      events,
      referenceDate,
      periodFrom: effectiveFrom,
      periodTo,
      scopeCurrency,
      assetClassById,
      assetId: params.assetId,
      calendarYear: params.calendarYear,
      goalMonthlyNet,
      hypotheticalRatePercent,
      openAssetIds,
    });
  }

  /**
   * APP-26G — economic snapshot (YoC / Dividend Yield / income-on-patrimony)
   * over canonical replay + persisted quotes. Read-only; quotes are read
   * from local persistence only (no provider fetch is triggered here).
   */
  async getEconomicAnalytics(params: {
    readonly portfolioId: string;
    readonly userId: string;
    readonly currency?: string;
    readonly referenceDate?: string;
  }): Promise<PortfolioEconomicSnapshot> {
    const referenceDate = params.referenceDate
      ? validateCivilDate(params.referenceDate, 'referenceDate')
      : todayCivilString();
    const scopeCurrency = (params.currency ?? 'BRL').toUpperCase();
    const { events, assetClassById, economicBaseByAssetId, tickerByAssetId, currencyByAssetId } = await this.loadCanonicalData(
      params.portfolioId,
      params.userId,
      { asOfDate: referenceDate },
    );
    const economicByAssetId = new Map<string, AssetEconomicInput>();
    const assetIds = [...economicBaseByAssetId.keys()];
    let quoteMap: Awaited<ReturnType<IMarketQuoteRepository['findLatestByAssets']>> | null = null;
    if (this.marketQuotes && assetIds.length > 0) {
      try {
        // APP-26H-R1-HV01/HV06 — eligible quote AS-OF the reference date
        // (latest tradingDate <= reference), never latest-then-reject.
        quoteMap =
          typeof this.marketQuotes.findLatestAsOfByAssets === 'function'
            ? await this.marketQuotes.findLatestAsOfByAssets(assetIds, LocalDate.from(referenceDate))
            : await this.marketQuotes.findLatestByAssets(assetIds);
      } catch {
        quoteMap = null;
      }
    }
    for (const [assetId, base] of economicBaseByAssetId.entries()) {
      const q = quoteMap?.get(assetId);
      economicByAssetId.set(assetId, {
        ...base,
        assetCurrency: base.assetCurrency ?? currencyByAssetId.get(assetId) ?? null,
        quote: q
          ? {
              close: q.close,
              currency: q.currency,
              tradingDate: q.tradingDate.toString(),
              provider: q.provider,
              capturedAt: q.lastFetchedAt instanceof Date ? q.lastFetchedAt.toISOString() : String(q.lastFetchedAt),
              providerSymbol: q.providerSymbol,
            }
          : null,
      });
    }
    // APP-26H-R2-R1-B — applied analytical classification overlays the legacy
    // catalog class for analytical consumers only (fiscal identity untouched).
    const appliedOverlay = await this.appliedAnalyticalByAsset([...assetClassById.keys()]);
    const effectiveClassById = new Map(assetClassById);
    for (const [aid, cls] of appliedOverlay) effectiveClassById.set(aid, cls);
    return buildPortfolioEconomicSnapshot({
      events,
      referenceDate,
      scopeCurrency,
      economicByAssetId,
      assetClassById: effectiveClassById,
      tickerByAssetId,
      proposalByAssetId: proposalByAssetId(tickerByAssetId),
    });
  }

  /**
   * APP-26H-R2 — read-only taxonomy quality + classification preview.
   * Applied class = canonical catalog type (unchanged). Proposed class is the
   * analytical-dimension audit proposal only; fiscal classification untouched.
   * Preview regroups RECEIVED income (all history) and current market values
   * by proposed vs applied class, segregated by currency. Zero writes.
   */
  async getTaxonomyQuality(params: {
    readonly portfolioId: string;
    readonly userId: string;
    readonly referenceDate?: string;
  }) {
    const referenceDate = params.referenceDate
      ? validateCivilDate(params.referenceDate, 'referenceDate')
      : todayCivilString();
    const { events, assetClassById, tickerByAssetId, currencyByAssetId } = await this.loadCanonicalData(
      params.portfolioId,
      params.userId,
      { asOfDate: referenceDate },
    );
    const brlEco = await this.getEconomicAnalytics({ portfolioId: params.portfolioId, userId: params.userId, currency: 'BRL', referenceDate });
    const usdEco = await this.getEconomicAnalytics({ portfolioId: params.portfolioId, userId: params.userId, currency: 'USD', referenceDate });
    const marketByAsset = new Map<string, string | null>();
    for (const r of [...brlEco.rows, ...usdEco.rows]) {
      if (r.marketValue !== null) marketByAsset.set(r.assetId, r.marketValue);
    }
    // RECEIVED income per asset+currency+period (canonical events). Periods are
    // explicit so previews reconcile against yearly references (HV06).
    const refIdx = Number(referenceDate.slice(0, 4)) * 12 + Number(referenceDate.slice(5, 7)) - 1;
    const ttmStartIdx = refIdx - 11;
    const fmtYm = (idx: number) => `${String(Math.floor(idx / 12)).padStart(4, '0')}-${String((idx % 12) + 1).padStart(2, '0')}`;
    const periodDefs: { key: string; label: string; inPeriod: (ym: string) => boolean }[] = [
      { key: 'ALL', label: 'Histórico completo', inPeriod: () => true },
      { key: '2025', label: '2025', inPeriod: (ym) => ym.startsWith('2025') },
      { key: '2026', label: '2026', inPeriod: (ym) => ym.startsWith('2026') },
      { key: 'TTM', label: `TTM (${fmtYm(ttmStartIdx)}–${referenceDate.slice(0, 7)})`, inPeriod: (ym) => ym >= fmtYm(ttmStartIdx) && ym <= referenceDate.slice(0, 7) },
    ];
    const receivedByAssetPeriod = new Map<string, Map<string, string>>(); // assetKey -> period -> total
    const receivedByAsset = new Map<string, { currency: string; total: string }>();
    for (const e of events) {
      if (e.productStatus !== 'RECEIVED' || !e.paymentDate || e.paymentDate > referenceDate) continue;
      const cur = String(e.currency).toUpperCase() as Currency;
      const key = `${e.assetId}::${e.currency}`;
      const prev = receivedByAsset.get(key);
      receivedByAsset.set(key, {
        currency: cur,
        total: prev ? Money.from(prev.total, cur).add(Money.from(e.netAmount, cur)).amount : e.netAmount,
      });
      const ym = e.paymentDate.slice(0, 7);
      const year = ym.slice(0, 4);
      let byPeriod = receivedByAssetPeriod.get(key);
      if (!byPeriod) { byPeriod = new Map(); receivedByAssetPeriod.set(key, byPeriod); }
      for (const def of periodDefs) {
        if (!def.inPeriod(ym)) continue;
        const cur2 = byPeriod.get(def.key) ?? '0';
        byPeriod.set(def.key, Money.from(cur2, cur).add(Money.from(e.netAmount, cur)).amount);
      }
      void year;
    }
    const proposals = proposalByAssetId(tickerByAssetId);
    const appliedOverlay = await this.appliedAnalyticalByAsset([...tickerByAssetId.keys()]);
    const items: TaxonomyPreviewItem[] = [];
    const assetIds = new Set<string>([...tickerByAssetId.keys(), ...assetClassById.keys()]);
    for (const assetId of [...assetIds].sort()) {
      const ticker = tickerByAssetId.get(assetId) ?? '';
      const appliedClass = appliedOverlay.get(assetId) ?? assetClassById.get(assetId) ?? 'NOT_CLASSIFIED';
      const proposed = proposals.get(assetId);
      const ccy = (currencyByAssetId.get(assetId) ?? 'BRL').toUpperCase();
      const received = receivedByAsset.get(`${assetId}::${ccy}`)?.total ?? '0';
      items.push({
        assetId,
        ticker,
        currency: ccy,
        appliedClass,
        proposedClass: proposed && proposed.proposedClass !== appliedClass ? proposed.proposedClass : null,
        receivedNet: received,
        marketValue: marketByAsset.get(assetId) ?? null,
      });
    }
    const preview = buildTaxonomyPreview(items);
    const details = items
      .filter((i) => proposals.has(i.assetId))
      .map((i) => {
        const p = TAXONOMY_PROPOSALS_BY_TICKER[i.ticker.toUpperCase()]!;
        return {
          assetId: i.assetId,
          ticker: i.ticker,
          appliedClass: i.appliedClass,
          proposedClass: p.proposedClass,
          regulatoryCategory: p.regulatoryCategory,
          legalNature: p.legalNature,
          strategy: p.strategy,
          quality: p.quality,
          reviewStatus: appliedOverlay.get(i.assetId) === p.proposedClass ? 'APPLIED' : 'PROPOSED',
          effectiveFrom: null as string | null,
          rationale: p.rationale,
          evidenceRefs: p.evidenceRefs,
          fiscalClassification: 'UNCHANGED_BY_ANALYTICAL_PROPOSAL',
        };
      });
    // HV02 — mutually-exclusive per-asset status distribution (sums to total)
    // kept separate from overlapping per-dimension counts.
    const exclusiveStatus = {
      AUTHORITATIVE_CONFIRMED: details.filter((d) => d.quality === 'AUTHORITATIVE_CONFIRMED' || d.reviewStatus === 'APPLIED').length,
      PROPOSED_ECONOMIC: details.filter((d) => d.proposedClass !== d.appliedClass).length,
      CONFIRMED_WITH_LIMITATIONS_ONLY: details.filter((d) => d.quality === 'CONFIRMED_WITH_LIMITATIONS').length,
      LEGACY_CLASSIFICATION: items.length - details.length,
    };
    const counts = {
      totalAssets: items.length,
      loadedClassifications: items.filter((i) => i.appliedClass !== 'NOT_CLASSIFIED').length,
      authoritativeConfirmed: exclusiveStatus.AUTHORITATIVE_CONFIRMED,
      proposedEconomicReclassifications: exclusiveStatus.PROPOSED_ECONOMIC,
      legacyUnreviewed: exclusiveStatus.LEGACY_CLASSIFICATION,
      exclusiveStatus,
      perDimension: {
        economicClass: {
          confirmed: exclusiveStatus.AUTHORITATIVE_CONFIRMED,
          proposed: exclusiveStatus.PROPOSED_ECONOMIC,
          legacy: exclusiveStatus.LEGACY_CLASSIFICATION,
        },
        regulatoryCategory: {
          confirmed: details.filter((d) => d.regulatoryCategory !== null).length,
          note: 'contagem sobreposta por dimensão (um ativo pode ter econômica legada + regulatória confirmada)',
        },
      },
    };
    // HV06 — per-period previews (applied vs simulated) with explicit totals.
    const periods = periodDefs.map((def) => {
      const periodItems: TaxonomyPreviewItem[] = items.map((i) => ({
        ...i,
        receivedNet: receivedByAssetPeriod.get(`${i.assetId}::${i.currency}`)?.get(def.key) ?? '0',
      }));
      const p = buildTaxonomyPreview(periodItems);
      const sumBRL = (buckets: typeof p.applied) =>
        buckets.filter((b) => b.currency === 'BRL').reduce((acc, b) => Money.from(acc, 'BRL' as Currency).add(Money.from(b.receivedNetTotal, 'BRL' as Currency)).amount, '0');
      return {
        key: def.key,
        label: def.label,
        applied: p.applied,
        simulated: p.preview,
        totalAppliedBRL: sumBRL(p.applied),
        totalSimulatedBRL: sumBRL(p.preview),
      };
    });
    return {
      referenceDate,
      classificationPolicy: 'CURRENT_APPLIED_FOR_PREVIEW (visão histórica reclassificada explicitamente rotulada; vigência das propostas não comprovada)',
      counts,
      proposals: details,
      preview: { applied: preview.applied, simulated: preview.preview },
      periods,
      items: items.map((i) => ({
        assetId: i.assetId,
        ticker: i.ticker,
        currency: i.currency,
        appliedClass: i.appliedClass,
        proposedClass: proposals.get(i.assetId)?.proposedClass ?? null,
        classificationQuality: proposals.get(i.assetId)?.quality ?? 'LEGACY_CLASSIFICATION',
        receivedNet: i.receivedNet,
        marketValue: i.marketValue,
      })),
    };
  }

  /**
   * APP-26H-R3 — income provider coverage matrix (read-only). Canonical PAID
   * income is never derived from observations; external events are classified
   * (future/past-due) and matched without promotion. Zero writes/calls.
   */
  async getIncomeCoverage(params: {
    readonly portfolioId: string;
    readonly userId: string;
    readonly currency?: string;
    readonly referenceDate?: string;
  }) {
    const referenceDate = params.referenceDate
      ? validateCivilDate(params.referenceDate, 'referenceDate')
      : todayCivilString();
    const scopeCurrency = (params.currency ?? 'BRL').toUpperCase();
    const { events, assetClassById, economicBaseByAssetId, tickerByAssetId, currencyByAssetId } =
      await this.loadCanonicalData(params.portfolioId, params.userId, { asOfDate: referenceDate });
    let observations: Awaited<ReturnType<IIncomeEventObservationRepository['findByPortfolioId']>> = [];
    if (this.incomeObservations) {
      try {
        observations = await this.incomeObservations.findByPortfolioId(params.portfolioId);
      } catch {
        observations = [];
      }
    }
    const appliedOverlay = await this.appliedAnalyticalByAsset([...tickerByAssetId.keys()]);
    const assets = [...tickerByAssetId.entries()]
      .filter(([, ticker]) => ticker)
      .map(([assetId, ticker]) => {
        const base = economicBaseByAssetId.get(assetId);
        const qty = base?.quantityNow ?? null;
        const positionStatus: 'OPEN' | 'CLOSED' | 'UNKNOWN' =
          qty !== null && Money.from(qty, scopeCurrency as Currency).isPositive()
            ? 'OPEN'
            : qty !== null
              ? 'CLOSED'
              : 'UNKNOWN';
        return {
          assetId,
          ticker,
          currency: (currencyByAssetId.get(assetId) ?? scopeCurrency).toUpperCase(),
          appliedClass: appliedOverlay.get(assetId) ?? assetClassById.get(assetId) ?? 'NOT_CLASSIFIED',
          positionStatus,
        };
      })
      .filter((a) => a.currency === scopeCurrency)
      .sort((x, y) => x.ticker.localeCompare(y.ticker));
    const authoritative = new Set(['B3_FILE', 'CVM', 'ISSUER', 'FUND_ADMINISTRATOR', 'OFFICIAL']);
    const externalEvents: ExternalIncomeEventInput[] = observations
      .filter((o) => o.currency.toUpperCase() === scopeCurrency)
      .map((o) => ({
        assetId: o.assetId ?? null,
        ticker: o.ticker,
        currency: o.currency,
        incomeType: o.normalizedIncomeType,
        paymentDate: o.paymentDate,
        recordDate: o.recordDate,
        exDate: o.exDate,
        declaredDate: o.declaredDate,
        amountPerUnit: o.rawRate,
        totalAmount: o.grossAmount ?? o.withholdingTax,
        amountNature: o.grossAmount !== null && o.withholdingTax !== null ? 'GROSS' : 'UNKNOWN',
        sourceType: o.providerSourceType,
        provider: o.provider,
        sourceEventId: o.providerEventId,
        observedAt: o.observedAt,
        paidEvidence: false, // observations never prove payment
      }));
    const matrix = buildIncomeCoverageMatrix({
      assets,
      canonicalEvents: events,
      externalEvents,
      authoritativeSourceTypes: authoritative,
      referenceDate,
      scopeCurrency,
    });
    return {
      currency: scopeCurrency,
      referenceDate,
      providers: [...new Set(observations.map((o) => o.provider))],
      observationCount: observations.length,
      assets: matrix.assets,
      summary: matrix.summary,
    };
  }

  /**
   * APP-26I — passive income projection (read-only, on-demand, never persisted).
   * REALIZED (canonical paid) / ANNOUNCED (future valid sources) / PROJECTED
   * (statistical) remain strictly separated; past-due never enters realized.
   */
  async getPassiveIncomeProjection(params: {
    readonly portfolioId: string;
    readonly userId: string;
    readonly currency?: string;
    readonly referenceDate?: string;
    readonly horizonMonths?: number;
  }) {
    const referenceDate = params.referenceDate
      ? validateCivilDate(params.referenceDate, 'referenceDate')
      : todayCivilString();
    const scopeCurrency = (params.currency ?? 'BRL').toUpperCase();
    const horizonRaw = params.horizonMonths ?? 12;
    const horizonMonths = Number.isFinite(horizonRaw) ? Math.min(24, Math.max(1, Math.floor(horizonRaw))) : 12;
    const { events, assetClassById, economicBaseByAssetId, tickerByAssetId, currencyByAssetId } =
      await this.loadCanonicalData(params.portfolioId, params.userId, { asOfDate: referenceDate });
    const appliedOverlay = await this.appliedAnalyticalByAsset([...tickerByAssetId.keys()]);
    const eco = await this.getEconomicAnalytics({ portfolioId: params.portfolioId, userId: params.userId, currency: scopeCurrency, referenceDate }).catch(() => null);
    const unitUnprovenByAsset = new Map<string, boolean>();
    for (const r of eco?.rows ?? []) {
      if (r.dividendYield.reasonCode === 'ECONOMIC_UNIT_COMPATIBILITY_UNPROVEN') unitUnprovenByAsset.set(r.assetId, true);
    }
    const assets: ProjectionAssetInput[] = [...tickerByAssetId.entries()]
      .filter(([, t]) => !!t)
      .map(([assetId, ticker]) => {
        const base = economicBaseByAssetId.get(assetId);
        const qty = base?.quantityNow ?? null;
        return {
          assetId,
          ticker,
          currency: (currencyByAssetId.get(assetId) ?? scopeCurrency).toUpperCase(),
          appliedClass: appliedOverlay.get(assetId) ?? assetClassById.get(assetId) ?? 'NOT_CLASSIFIED',
          positionStatus: (qty !== null && Money.from(qty, scopeCurrency as Currency).isPositive()
            ? 'OPEN'
            : qty !== null
              ? 'CLOSED'
              : 'UNKNOWN') as ProjectionAssetInput['positionStatus'],
          quantityNow: qty,
          unitCompatibilityUnproven: unitUnprovenByAsset.get(assetId) ?? false,
        };
      })
      .filter((a) => a.currency === scopeCurrency)
      .sort((x, y) => x.ticker.localeCompare(y.ticker));
    const historicalEvents: ProjectionEventInput[] = events
      .filter((e) => e.productStatus === 'RECEIVED' && e.paymentDate !== null && e.paymentDate <= referenceDate)
      .map((e) => ({
        assetId: e.assetId,
        ticker: e.ticker,
        currency: String(e.currency),
        incomeType: e.incomeType,
        paymentDate: e.paymentDate!,
        netAmount: e.netAmount,
        amountPerUnit: e.amountPerUnit,
      }));
    let observations: Awaited<ReturnType<IIncomeEventObservationRepository['findByPortfolioId']>> = [];
    if (this.incomeObservations) {
      try { observations = await this.incomeObservations.findByPortfolioId(params.portfolioId); } catch { observations = []; }
    }
    const externalEvents: ExternalIncomeEventInput[] = observations.map((o) => ({
      assetId: o.assetId ?? null,
      ticker: o.ticker,
      currency: o.currency,
      incomeType: o.normalizedIncomeType,
      paymentDate: o.paymentDate,
      recordDate: o.recordDate,
      exDate: o.exDate,
      declaredDate: o.declaredDate,
      amountPerUnit: o.rawRate,
      totalAmount: o.grossAmount ?? o.withholdingTax,
      amountNature: o.grossAmount !== null && o.withholdingTax !== null ? 'GROSS' : 'UNKNOWN',
      sourceType: o.providerSourceType,
      provider: o.provider,
      sourceEventId: o.providerEventId,
      observedAt: o.observedAt,
      paidEvidence: false,
    }));
    return buildPassiveIncomeProjection({
      referenceDate,
      horizonMonths,
      scopeCurrency,
      assets,
      historicalEvents,
      externalEvents,
      authoritativeSourceTypes: new Set(['B3_FILE', 'CVM', 'ISSUER', 'FUND_ADMINISTRATOR', 'OFFICIAL']),
    });
  }

  /** APP-26I — no-look-ahead backtest against canonical paid after the reference. */
  async getProjectionBacktest(params: {
    readonly portfolioId: string;
    readonly userId: string;
    readonly currency?: string;
    readonly referenceDate: string;
    readonly horizonMonths?: number;
  }) {
    const referenceDate = validateCivilDate(params.referenceDate, 'referenceDate');
    const scopeCurrency = (params.currency ?? 'BRL').toUpperCase();
    const horizonMonths = Math.min(24, Math.max(1, Math.floor(params.horizonMonths ?? 3)));
    const proj = await this.getPassiveIncomeProjection({
      portfolioId: params.portfolioId,
      userId: params.userId,
      currency: scopeCurrency,
      referenceDate,
      horizonMonths,
    });
    // Actuals: canonical RECEIVED after reference (loaded without asOf filter via events in projection call is as-of; reload full)
    const { events } = await this.loadCanonicalData(params.portfolioId, params.userId);
    const actuals: ProjectionEventInput[] = events
      .filter((e) => e.productStatus === 'RECEIVED' && e.paymentDate !== null && e.paymentDate > referenceDate)
      .map((e) => ({
        assetId: e.assetId,
        ticker: e.ticker,
        currency: String(e.currency),
        incomeType: e.incomeType,
        paymentDate: e.paymentDate!,
        netAmount: e.netAmount,
        amountPerUnit: e.amountPerUnit,
      }));
    // Compare as-of projection timeline (no look-ahead) vs canonical actuals:
    const cur = scopeCurrency as Currency;
    const refIdx = Number(referenceDate.slice(0, 4)) * 12 + Number(referenceDate.slice(5, 7)) - 1;
    let absSum = '0';
    let biasSum = '0';
    let mapeSum = '0';
    let points = 0;
    let mapePoints = 0;
    for (let i = 0; i < horizonMonths; i++) {
      const idx = refIdx + 1 + i;
      const period = `${String(Math.floor(idx / 12)).padStart(4, '0')}-${String((idx % 12) + 1).padStart(2, '0')}`;
      const actual = actuals
        .filter((e) => e.currency.toUpperCase() === scopeCurrency && e.paymentDate.slice(0, 7) === period)
        .reduce((acc, e) => Money.from(acc, cur).add(Money.from(e.netAmount, cur)).amount, '0');
      const projected = proj.timeline.find((t) => t.period === period)?.projected.base;
      if (projected === null || projected === undefined) continue;
      const err = Money.from(projected, cur).subtract(Money.from(actual, cur)).amount;
      const absErr = Money.from(err, cur).isNegative() ? Money.from(err, cur).negate().amount : err;
      absSum = Money.from(absSum, cur).add(Money.from(absErr, cur)).amount;
      biasSum = Money.from(biasSum, cur).add(Money.from(err, cur)).amount;
      points += 1;
      if (Money.from(actual, cur).isPositive()) {
        const pct = Quantity.from(absErr).divide(Quantity.from(actual)).multiply(Quantity.from('100')).value;
        mapeSum = Money.from(mapeSum, cur).add(Money.from(pct, cur)).amount;
        mapePoints += 1;
      }
    }
    return {
      referenceDate,
      horizonMonths,
      currency: scopeCurrency,
      points,
      mae: points > 0 ? Quantity.from(absSum).divide(Quantity.from(String(points))).value : null,
      bias: points > 0 ? Quantity.from(biasSum).divide(Quantity.from(String(points))).value : null,
      mapePercent: mapePoints > 0 ? Quantity.from(mapeSum).divide(Quantity.from(String(mapePoints))).value : null,
      mapePoints,
      note: 'Backtest sem look-ahead: projeção calculada somente com dados conhecidos até a referência; erro vs pagos canônicos posteriores.',
    };
  }

  /**
   * APP-26J — deterministic reinvestment simulation (read-only, on-demand).
   * Consumes the APP-26I projection; simulated layer never persists and never
   * materializes as canonical fact. Fail-closed on invalid assumptions.
   */
  async getReinvestmentSimulation(params: {
    readonly portfolioId: string;
    readonly userId: string;
    readonly currency?: string;
    readonly referenceDate?: string;
    readonly horizonMonths?: number;
    readonly scenario?: string;
    readonly reinvestmentRatePercent?: string;
    readonly monthlyContribution?: string;
    readonly contributionTiming?: string;
    readonly strategy?: string;
    readonly granularity?: string;
    readonly feeRatePercent?: string;
    readonly annualPriceGrowthPercent?: string;
    readonly annualIncomeGrowthPercent?: string;
    readonly pricePolicy?: string;
    readonly customWeights?: string;
  }) {
    const referenceDate = params.referenceDate
      ? validateCivilDate(params.referenceDate, 'referenceDate')
      : todayCivilString();
    const scopeCurrency = (params.currency ?? 'BRL').toUpperCase();
    const horizonMonths = Math.min(240, Math.max(1, Math.floor(params.horizonMonths ?? 12)));
    const scenarioRaw = (params.scenario ?? 'BASE').toUpperCase();
    const scenario = (['CONSERVATIVE', 'BASE', 'UPPER'].includes(scenarioRaw) ? scenarioRaw : 'BASE') as SimulationAssumptions['scenario'];
    const rate = params.reinvestmentRatePercent ?? '0';
    const rateNum = Number(rate);
    if (!Number.isFinite(rateNum) || rateNum < 0 || rateNum > 100) {
      throw new BadRequestException({ code: 'VALIDATION.INVALID_INPUT', message: 'reinvestmentRatePercent must be 0..100' });
    }
    const contribution = params.monthlyContribution ?? '0';
    if (!/^\d+(\.\d+)?$/.test(contribution)) {
      throw new BadRequestException({ code: 'VALIDATION.INVALID_INPUT', message: 'monthlyContribution must be a non-negative decimal string' });
    }
    const strategyRaw = (params.strategy ?? 'CURRENT_PORTFOLIO_PROPORTIONAL').toUpperCase();
    const strategy = (['NO_REINVESTMENT', 'CURRENT_PORTFOLIO_PROPORTIONAL', 'USER_DEFINED_WEIGHTS'].includes(strategyRaw)
      ? strategyRaw
      : 'CURRENT_PORTFOLIO_PROPORTIONAL') as SimulationAssumptions['strategy'];
    let customWeights: Record<string, string> | undefined;
    if (params.customWeights) {
      try {
        customWeights = JSON.parse(params.customWeights) as Record<string, string>;
      } catch {
        throw new BadRequestException({ code: 'VALIDATION.INVALID_INPUT', message: 'customWeights must be JSON object assetId->percent' });
      }
    }
    const assumptions: SimulationAssumptions = {
      referenceDate,
      currency: scopeCurrency,
      horizonMonths,
      scenario,
      reinvestmentRatePercent: rateNum === 0 ? '0' : rate,
      monthlyContribution: contribution,
      contributionTiming: params.contributionTiming === 'START' ? 'START' : 'END',
      strategy: rateNum === 0 ? 'NO_REINVESTMENT' : strategy,
      customWeights,
      granularity: params.granularity === 'WHOLE_UNITS' ? 'WHOLE_UNITS' : 'FRACTIONAL_HYPOTHETICAL',
      feeRatePercent: params.feeRatePercent ?? '0',
      annualPriceGrowthPercent: params.annualPriceGrowthPercent ?? '0',
      annualIncomeGrowthPercent: params.annualIncomeGrowthPercent ?? '0',
      pricePolicy: params.pricePolicy === 'DATED_ALLOWED' ? 'DATED_ALLOWED' : 'STRICT',
    };
    const projection = await this.getPassiveIncomeProjection({
      portfolioId: params.portfolioId,
      userId: params.userId,
      currency: scopeCurrency,
      referenceDate,
      horizonMonths: Math.min(12, horizonMonths),
    });
    const eco = await this.getEconomicAnalytics({
      portfolioId: params.portfolioId,
      userId: params.userId,
      currency: scopeCurrency,
      referenceDate,
    }).catch(() => null);
    const ecoByAsset = new Map((eco?.rows ?? []).map((r) => [r.assetId, r]));
    const assets: SimulationAssetState[] = projection.assets.map((a) => {
      const row = ecoByAsset.get(a.assetId);
      const unitUnproven = row?.dividendYield.reasonCode === 'ECONOMIC_UNIT_COMPATIBILITY_UNPROVEN';
      return {
        assetId: a.assetId,
        ticker: a.ticker,
        appliedClass: a.appliedClass,
        initialQuantity: row?.quantityNow ?? '0',
        unitBasisProven: a.method !== 'INSUFFICIENT' && !unitUnproven && row?.quantityNow != null && Money.from(row.quantityNow, scopeCurrency as Currency).isPositive(),
        price: {
          assetId: a.assetId,
          close: row?.quoteClose ?? null,
          currency: scopeCurrency,
          tradingDate: row?.quoteDate ?? null,
          temporalState: row?.quoteTemporalState ?? null,
        },
      };
    });
    const simulation = runReinvestmentSimulation({ projection, assets, assumptions });
    return { simulation, projectionSummary: projection.summary };
  }

  /** APP-26J — comparison of reinvestment rates under identical assumptions. */
  async getReinvestmentComparison(params: Parameters<GetCanonicalIncomeUseCase['getReinvestmentSimulation']>[0]) {
    const base = await this.getReinvestmentSimulation({ ...params, reinvestmentRatePercent: '50' });
    const { simulation: s0 } = await this.getReinvestmentSimulation({ ...params, reinvestmentRatePercent: '0' });
    const { simulation: s100 } = await this.getReinvestmentSimulation({ ...params, reinvestmentRatePercent: '100' });
    const pick = (s: typeof s0) => ({
      ratePercent: s.assumptions.reinvestmentRatePercent,
      finalVirtualWealth: s.totals.finalVirtualWealth,
      cumulativeIncome: s.totals.cumulativeIncome,
      cumulativeReinvested: s.totals.cumulativeReinvested,
      cumulativeWithdrawn: s.totals.cumulativeWithdrawn,
      finalCash: s.totals.finalCash,
    });
    return {
      referenceDate: base.simulation.assumptions.referenceDate,
      currency: base.simulation.assumptions.currency,
      scenarios: [pick(s0), pick(base.simulation), pick(s100)],
      incremental100vs0Wealth: (() => {
        const cur = base.simulation.assumptions.currency as Currency;
        return Money.from(s100.totals.finalVirtualWealth, cur).subtract(Money.from(s0.totals.finalVirtualWealth, cur)).amount;
      })(),
      label: 'SIMULAÇÃO HIPOTÉTICA — cenários comparativos com premissas idênticas',
    };
  }

  /**
   * APP-26K — deterministic financial goal evaluation over the APP-26J
   * simulated path (pure calculation, zero persistence, zero writes).
   */
  async evaluateFinancialGoal(params: {
    readonly portfolioId: string;
    readonly userId: string;
    readonly goal: FinancialGoal;
    readonly reinvestmentRatePercent?: string;
    readonly monthlyContribution?: string;
    readonly strategy?: string;
    readonly granularity?: string;
    readonly pricePolicy?: string;
    readonly scenario?: string;
  }) {
    try {
      validateFinancialGoal(params.goal);
    } catch (e) {
      throw new BadRequestException({ code: 'VALIDATION.INVALID_INPUT', message: (e as Error).message });
    }
    const currency = params.goal.currency.toUpperCase();
    const { simulation, projectionSummary } = await this.getReinvestmentSimulation({
      portfolioId: params.portfolioId,
      userId: params.userId,
      currency,
      referenceDate: params.goal.referenceDate,
      horizonMonths: params.goal.maxHorizonMonths,
      scenario: params.scenario,
      reinvestmentRatePercent: params.reinvestmentRatePercent ?? '100',
      monthlyContribution: params.monthlyContribution ?? '0',
      strategy: params.strategy,
      granularity: params.granularity,
      pricePolicy: params.pricePolicy,
    });
    const proj = await this.getPassiveIncomeProjection({
      portfolioId: params.portfolioId,
      userId: params.userId,
      currency,
      referenceDate: params.goal.referenceDate,
      horizonMonths: 12,
    }).catch(() => null);
    const realized12 = proj?.summary.realizedLast12Months ?? null;
    const evaluation = evaluateFinancialGoal({
      simulation,
      goal: params.goal,
      initialTrailing12Average: realized12 !== null ? Quantity.from(realized12).divide(Quantity.from('12')).value : null,
      initialTrailing12Total: realized12,
    });
    const insufficientFoundation =
      currency === 'USD' && (proj?.summary.projectedAssets ?? 0) === 0;
    return {
      evaluation,
      simulationTotals: simulation.totals,
      coverage: simulation.coverage,
      projectionSummary,
      status: insufficientFoundation ? 'INSUFFICIENT_PROJECTION_FOUNDATION' : evaluation.reachedSustainable ? 'SUSTAINABLE_ACHIEVEMENT_SIMULATED' : evaluation.reachedFirstCrossing ? 'FIRST_CROSSING_ONLY' : 'NOT_REACHED_IN_HORIZON',
      label: 'SIMULAÇÃO HIPOTÉTICA — NÃO É GARANTIA DE RESULTADO',
    };
  }

  /** APP-26K — sensitivity comparison (contributions x rates, identical other assumptions). */
  async compareFinancialGoals(params: {
    readonly portfolioId: string;
    readonly userId: string;
    readonly goal: FinancialGoal;
    readonly scenario?: string;
    readonly pricePolicy?: string;
    readonly granularity?: string;
    readonly strategy?: string;
  }) {
    const byContribution: { label: string; evaluation: ReturnType<typeof evaluateFinancialGoal> }[] = [];
    for (const c of ['0', '500', '1000']) {
      const r = await this.evaluateFinancialGoal({
        portfolioId: params.portfolioId,
        userId: params.userId,
        goal: params.goal,
        scenario: params.scenario,
        pricePolicy: params.pricePolicy,
        granularity: params.granularity,
        strategy: params.strategy,
        reinvestmentRatePercent: '100',
        monthlyContribution: c,
      });
      byContribution.push({ label: `aporte-${c}`, evaluation: r.evaluation });
    }
    const byRate: { label: string; evaluation: ReturnType<typeof evaluateFinancialGoal> }[] = [];
    for (const rate of ['0', '50', '100']) {
      const r = await this.evaluateFinancialGoal({
        portfolioId: params.portfolioId,
        userId: params.userId,
        goal: params.goal,
        scenario: params.scenario,
        pricePolicy: params.pricePolicy,
        granularity: params.granularity,
        strategy: params.strategy,
        reinvestmentRatePercent: rate,
        monthlyContribution: '0',
      });
      byRate.push({ label: `reinvest-${rate}`, evaluation: r.evaluation });
    }
    return {
      byContribution: compareGoalScenarios(byContribution),
      byRate: compareGoalScenarios(byRate),
      label: 'SIMULAÇÃO HIPOTÉTICA — NÃO É GARANTIA DE RESULTADO',
    };
  }

  /** APP-26K — goal eligibility/coverage summary (projection + price modes). */
  async getFinancialGoalEligibility(params: {
    readonly portfolioId: string;
    readonly userId: string;
    readonly currency?: string;
    readonly referenceDate?: string;
  }) {
    const currency = (params.currency ?? 'BRL').toUpperCase();
    const referenceDate = params.referenceDate ? validateCivilDate(params.referenceDate, 'referenceDate') : todayCivilString();
    const proj = await this.getPassiveIncomeProjection({
      portfolioId: params.portfolioId,
      userId: params.userId,
      currency,
      referenceDate,
      horizonMonths: 12,
    });
    const eco = await this.getEconomicAnalytics({
      portfolioId: params.portfolioId,
      userId: params.userId,
      currency,
      referenceDate,
    }).catch(() => null);
    const strictEligible = (eco?.rows ?? []).filter(
      (r) => r.quoteTemporalState === 'CURRENT_EXPECTED_SESSION' || r.quoteTemporalState === 'RECENT_WITHIN_TOLERANCE',
    ).length;
    const datedEligible = (eco?.rows ?? []).filter(
      (r) => r.quoteClose !== null && r.quoteTemporalState !== 'INVALID' && r.quoteTemporalState !== 'MISSING' && r.quoteTemporalState !== 'FUTURE_DATED',
    ).length;
    return {
      currency,
      referenceDate,
      projectedAssets: proj.summary.projectedAssets,
      eligibleAssets: proj.summary.eligibleAssets,
      insufficientAssets: proj.summary.insufficientAssets,
      coverageByQuality: proj.summary.coverageByQuality,
      priceEligibleStrict: strictEligible,
      priceEligibleDatedAllowed: datedEligible,
      status: currency === 'USD' && proj.summary.projectedAssets === 0 ? 'INSUFFICIENT_PROJECTION_FOUNDATION' : 'ELIGIBLE',
      limitations: proj.limitations,
    };
  }

  /** APP-26F — analytics XLSX export respecting the same filters as the read models. */
  async exportAnalyticsXlsx(params: IncomeAnalyticsParams & { generatedAt: string }): Promise<Buffer> {
    const analytics = await this.getAnalytics(params);
    const economic = await this.getEconomicAnalytics({
      portfolioId: params.portfolioId,
      userId: params.userId,
      currency: params.currency,
      referenceDate: params.referenceDate,
    }).catch(() => null);
    const portfolio =
      (await this.portfolios.findByIdAndUserId(params.portfolioId, params.userId)) ??
      (await this.portfolios.findById(params.portfolioId));
    const taxonomy = await this.getTaxonomyQuality({
      portfolioId: params.portfolioId,
      userId: params.userId,
      referenceDate: params.referenceDate,
    }).catch(() => null);
    const incomeCoverage = await this.getIncomeCoverage({
      portfolioId: params.portfolioId,
      userId: params.userId,
      currency: params.currency,
      referenceDate: params.referenceDate,
    }).catch(() => null);
    const projection = await this.getPassiveIncomeProjection({
      portfolioId: params.portfolioId,
      userId: params.userId,
      currency: params.currency,
      referenceDate: params.referenceDate,
      horizonMonths: 12,
    }).catch(() => null);
    const goalExport = await this.evaluateFinancialGoal({
      portfolioId: params.portfolioId,
      userId: params.userId,
      goal: {
        goalType: 'MONTHLY_PASSIVE_INCOME',
        targetAmount: '5000',
        currency: params.currency ?? 'BRL',
        referenceDate: analytics.referenceDate,
        maxHorizonMonths: 120,
        sustainabilityRule: 'TRAILING_12M_AVERAGE',
      },
      scenario: 'BASE',
      reinvestmentRatePercent: '100',
      monthlyContribution: '0',
      strategy: 'CURRENT_PORTFOLIO_PROPORTIONAL',
      granularity: 'FRACTIONAL_HYPOTHETICAL',
      pricePolicy: 'STRICT',
    }).catch(() => null);
    const simulationExport = await this.getReinvestmentSimulation({
      portfolioId: params.portfolioId,
      userId: params.userId,
      currency: params.currency,
      referenceDate: params.referenceDate,
      horizonMonths: 12,
      scenario: 'BASE',
      reinvestmentRatePercent: '100',
      monthlyContribution: '0',
      strategy: 'CURRENT_PORTFOLIO_PROPORTIONAL',
      granularity: 'FRACTIONAL_HYPOTHETICAL',
      pricePolicy: 'STRICT',
    }).catch(() => null);
    return buildIncomeAnalyticsWorkbook({
      portfolioName: portfolio?.name ?? null,
      generatedAt: params.generatedAt,
      referenceDate: analytics.referenceDate,
      currency: analytics.currency,
      periodFrom: analytics.periodFrom,
      periodTo: analytics.periodTo,
      preset: params.preset ?? 'currentYear',
      totalReceivedNet: analytics.totalReceivedNet,
      paymentCount: analytics.paymentCount,
      payingAssetsCount: analytics.payingAssetsCount,
      monthlyAverage: analytics.monthlyAverage,
      bestMonth: analytics.bestMonth,
      trailing12Months: analytics.trailing12Months,
      monthlySeries: analytics.monthlySeries,
      annualSeries: analytics.annualSeries,
      ranking: analytics.ranking,
      compositionByType: analytics.compositionByType,
      compositionByClass: analytics.compositionByClass,
      concentration: analytics.concentration,
      regularity: analytics.regularity,
      regularityHeatmap: analytics.regularityHeatmap,
      calendar: analytics.calendar,
      quality: analytics.quality,
      returns: analytics.returns,
      economic,
      taxonomy: taxonomy
        ? {
            counts: taxonomy.counts,
            proposals: taxonomy.proposals.map((p) => ({
              ticker: p.ticker,
              appliedClass: p.appliedClass,
              proposedClass: p.proposedClass,
              regulatoryCategory: p.regulatoryCategory,
              quality: p.quality,
              reviewStatus: p.reviewStatus,
            })),
            preview: taxonomy.preview,
            periods: taxonomy.periods,
          }
        : null,
      incomeCoverage: incomeCoverage
        ? {
            assets: incomeCoverage.assets.map((a) => ({
              ticker: a.ticker,
              appliedClass: a.appliedClass,
              hasCanonicalPaid: a.hasCanonicalPaid,
              hasProviderCoverage: a.hasProviderCoverage,
              hasFutureCoverage: a.hasFutureCoverage,
              coverageStatus: a.coverageStatus,
              gapReasons: a.gapReasons,
              futureEventCount: a.futureEventCount,
              pastDueEventCount: a.pastDueEventCount,
              conflictCount: a.conflictCount,
              lastCanonicalPaymentDate: a.lastCanonicalPaymentDate,
            })),
            summary: incomeCoverage.summary,
          }
        : null,
      projection: projection
        ? {
            currency: projection.currency,
            referenceDate: projection.referenceDate,
            horizonMonths: projection.horizonMonths,
            summary: projection.summary,
            assets: projection.assets.map((a) => ({
              ticker: a.ticker,
              appliedClass: a.appliedClass,
              method: a.method,
              quality: a.quality,
              announcedKnownTotal: a.announcedKnownTotal,
              projectedByScenario: a.projectedByScenario,
              limitations: a.limitations,
            })),
          }
        : null,
      simulation: simulationExport
        ? {
            assumptions: {
              referenceDate: simulationExport.simulation.assumptions.referenceDate,
              currency: simulationExport.simulation.assumptions.currency,
              horizonMonths: simulationExport.simulation.assumptions.horizonMonths,
              scenario: simulationExport.simulation.assumptions.scenario,
              reinvestmentRatePercent: simulationExport.simulation.assumptions.reinvestmentRatePercent,
              strategy: simulationExport.simulation.assumptions.strategy,
              granularity: simulationExport.simulation.assumptions.granularity,
              pricePolicy: simulationExport.simulation.assumptions.pricePolicy,
            },
            inputFingerprint: simulationExport.simulation.inputFingerprint,
            totals: simulationExport.simulation.totals,
            months: simulationExport.simulation.months,
            assets: simulationExport.simulation.assets,
          }
        : null,
      goal: goalExport
        ? {
            goalType: goalExport.evaluation.goal.goalType,
            targetAmount: goalExport.evaluation.goal.targetAmount,
            currency: goalExport.evaluation.goal.currency,
            referenceDate: goalExport.evaluation.goal.referenceDate,
            horizonMonths: goalExport.evaluation.goal.maxHorizonMonths,
            sustainabilityRule: goalExport.evaluation.goal.sustainabilityRule,
            status: goalExport.status,
            firstCrossingPeriod: goalExport.evaluation.firstCrossingPeriod,
            sustainablePeriod: goalExport.evaluation.sustainablePeriod,
            gapAtEnd: goalExport.evaluation.gapAtEnd,
            finalMetric: goalExport.evaluation.finalMetric,
            fingerprint: goalExport.evaluation.fingerprint,
            months: goalExport.evaluation.months,
          }
        : null,
    });
  }
}

export type IncomeAnalyticsPreset =
  | 'currentYear'
  | 'previousYear'
  | 'last3'
  | 'last6'
  | 'last12'
  | 'last24'
  | 'all'
  | 'custom';

export interface IncomeAnalyticsParams {
  readonly portfolioId: string;
  readonly userId: string;
  readonly currency?: string;
  readonly preset?: IncomeAnalyticsPreset;
  readonly from?: string;
  readonly to?: string;
  readonly referenceDate?: string;
  readonly assetId?: string;
  readonly calendarYear?: number;
  readonly goalMonthlyNet?: string | null;
  readonly hypotheticalRatePercent?: string | null;
}

function shiftMonthsCivil(year: number, month: number, delta: number): { year: number; month: number } {
  const zero = year * 12 + (month - 1) + delta;
  return { year: Math.floor(zero / 12), month: ((zero % 12) + 12) % 12 + 1 };
}

function resolveAnalyticsPeriod(
  params: IncomeAnalyticsParams,
  referenceDate: string,
): { periodFrom: string; periodTo: string } {
  const refYear = Number(referenceDate.slice(0, 4));
  const refMonth = Number(referenceDate.slice(5, 7));
  const ym = (y: number, m: number) => `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}`;
  switch (params.preset ?? 'currentYear') {
    case 'currentYear':
      return { periodFrom: `${refYear}-01-01`, periodTo: referenceDate };
    case 'previousYear':
      return { periodFrom: `${refYear - 1}-01-01`, periodTo: `${refYear - 1}-12-31` };
    case 'last3':
    case 'last6':
    case 'last12':
    case 'last24': {
      const n = params.preset === 'last3' ? 3 : params.preset === 'last6' ? 6 : params.preset === 'last12' ? 12 : 24;
      const s = shiftMonthsCivil(refYear, refMonth, -(n - 1));
      return { periodFrom: `${ym(s.year, s.month)}-01`, periodTo: referenceDate };
    }
    case 'all':
      return { periodFrom: '2000-01-01', periodTo: referenceDate };
    case 'custom': {
      if (!params.from || !params.to) {
        throw new BadRequestException({
          code: 'VALIDATION.INVALID_INPUT',
          message: 'Custom analytics period requires from and to (YYYY-MM-DD).',
        });
      }
      validateCivilDate(params.from, 'from');
      validateCivilDate(params.to, 'to');
      if (params.from > params.to) {
        throw new BadRequestException({
          code: 'VALIDATION.INVALID_INPUT',
          message: `Invalid analytics period: from '${params.from}' is after to '${params.to}'.`,
        });
      }
      return { periodFrom: params.from, periodTo: params.to };
    }
  }
}

function validateDecimalParam(raw: string | null | undefined, label: string): string | null {
  if (raw === null || raw === undefined || raw === '') return null;
  if (!/^-?\d+(\.\d+)?$/.test(raw)) {
    throw new BadRequestException({
      code: 'VALIDATION.INVALID_INPUT',
      message: `Invalid ${label} '${raw}'. Expected a decimal string.`,
    });
  }
  return raw;
}

// Methods appended into the class via prototype-safe insertion below (see getAnalytics).
function validateHistoryRange(filter: IncomeHistoryFilter): void {
  if (filter.from !== undefined) validateCivilDate(filter.from, 'from');
  if (filter.to !== undefined) validateCivilDate(filter.to, 'to');
  if (filter.from !== undefined && filter.to !== undefined && filter.from > filter.to) {
    throw new BadRequestException({
      code: 'VALIDATION.INVALID_INPUT',
      message: `Invalid payment-date range: from '${filter.from}' is after to '${filter.to}'.`,
    });
  }
}
