/**
 * APP-26G — Pure economic indicators over canonical income events +
 * explicitly-assembled economic inputs (replay quantities/costs, persisted
 * quotes, ledger corporate actions). Fail-closed: every value requires a
 * proven numerator AND denominator; unknown is null, never zero/invented.
 * Per-unit income is NEVER derived from current quantity.
 */
import { Currency, Money, Quantity } from '@atlas/domain';
import { resolveTtmCoverageQuality, type CoverageResolutionContext } from './coverage';
import { roundDecimalHalfUp } from './identity';
import type {
  AssetEconomicInput,
  AssetEconomicRow,
  CanonicalIncomeEvent,
  EconomicMetric,
  IncomeDataQualityStatus,
  PortfolioEconomicSnapshot,
  QuoteFreshness,
} from './types';
import { deriveSourceCoverageRangesFromEvents } from './coverage';

function addM(a: string, b: string, cur: Currency): string {
  return Money.from(a, cur).add(Money.from(b, cur)).amount;
}
function divQ(num: string, den: string): string {
  return Quantity.from(num).divide(Quantity.from(den)).value;
}
function mulQ(a: string, b: string): string {
  return Quantity.from(a).multiply(Quantity.from(b)).value;
}
function fmtYM(year: number, month: number): string {
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}`;
}
function ymIndex(ym: string): number {
  return Number(ym.slice(0, 4)) * 12 + Number(ym.slice(5, 7)) - 1;
}
/**
 * APP-26H/H03 — expected last completed session by weekend roll-back only.
 * Holidays/special sessions are NOT modeled (no authoritative local calendar):
 * freshness near holidays therefore degrades to EFFECTIVE_DATE_UNVERIFIED,
 * never fabricated as FRESH. Documented limitation, reviewed in APP-26H-R1.
 */
export function expectedLastSessionCivil(referenceDate: string): string {
  const y = Number(referenceDate.slice(0, 4));
  const m = Number(referenceDate.slice(5, 7));
  const d = Number(referenceDate.slice(8, 10));
  const dt = new Date(Date.UTC(y, m - 1, d));
  let wd = dt.getUTCDay();
  while (wd === 0 || wd === 6) {
    dt.setUTCDate(dt.getUTCDate() - 1);
    wd = dt.getUTCDay();
  }
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export type QuoteClassificationInput = {
  readonly close: string;
  readonly currency: string;
  readonly tradingDate: string;
} | null;

/**
 * APP-26H/H03 canonical classification. Structural validity (identity/currency/
 * positive/date<=reference) is evaluated independently from freshness.
 * Weekend tradingDate can never be an effective session date -> UNVERIFIED.
 */
export function classifyQuoteFreshness(
  quote: QuoteClassificationInput,
  referenceDate: string,
  expectedCurrency: string,
): QuoteFreshness {
  return classifyQuoteTemporal(quote, referenceDate, expectedCurrency).freshness;
}

/**
 * APP-26H-R1/R03 — separated dimensions: structural validity, effective-date
 * proof and recency. A weekday-dated quote keeps its proven date as it ages
 * (age moves it CURRENT -> RECENT -> STALE, never erases proof). A
 * weekend-dated persisted tradingDate has no proven effective date: capture
 * on a weekend is not a weekend session. Holidays are NOT modeled (no
 * authoritative local calendar), so CURRENT_EXPECTED_SESSION means
 * "equals the weekend-rolled-back expected date", a conservative proxy —
 * never a fabricated holiday calendar.
 */
export function classifyQuoteTemporal(
  quote: QuoteClassificationInput,
  referenceDate: string,
  expectedCurrency: string,
): {
  readonly freshness: QuoteFreshness;
  readonly temporalState: import('./types').QuoteTemporalState;
  readonly effectiveDateProven: boolean | null;
  readonly ageDays: number | null;
} {
  if (!quote) return { freshness: 'MISSING', temporalState: 'MISSING', effectiveDateProven: null, ageDays: null };
  const cur = expectedCurrency.toUpperCase() as Currency;
  if (quote.currency.toUpperCase() !== cur || !Money.from(quote.close, cur).isPositive()) {
    return { freshness: 'INVALID', temporalState: 'INVALID', effectiveDateProven: null, ageDays: null };
  }
  const age = daysBetweenCivil(quote.tradingDate, referenceDate);
  if (age < 0) return { freshness: 'FUTURE_DATED', temporalState: 'FUTURE_DATED', effectiveDateProven: null, ageDays: age };
  const y = Number(quote.tradingDate.slice(0, 4));
  const mo = Number(quote.tradingDate.slice(5, 7));
  const d = Number(quote.tradingDate.slice(8, 10));
  const weekday = new Date(Date.UTC(y, mo - 1, d)).getUTCDay();
  if (weekday === 0 || weekday === 6) {
    return { freshness: 'EFFECTIVE_DATE_UNVERIFIED', temporalState: 'EFFECTIVE_DATE_UNVERIFIED', effectiveDateProven: false, ageDays: age };
  }
  if (quote.tradingDate === expectedLastSessionCivil(referenceDate)) {
    return { freshness: 'FRESH', temporalState: 'CURRENT_EXPECTED_SESSION', effectiveDateProven: true, ageDays: age };
  }
  // Documented operational tolerance (APP-26H): weekday-proven within 4 civil
  // days covers the normal Fri->Mon gap. This is RECENT, not proven-current.
  if (age <= 4) {
    return { freshness: 'FRESH', temporalState: 'RECENT_WITHIN_TOLERANCE', effectiveDateProven: true, ageDays: age };
  }
  return { freshness: 'STALE', temporalState: 'STALE', effectiveDateProven: true, ageDays: age };
}

function daysBetweenCivil(fromYmd: string, toYmd: string): number {
  const a = Date.UTC(Number(fromYmd.slice(0, 4)), Number(fromYmd.slice(5, 7)) - 1, Number(fromYmd.slice(8, 10)));
  const b = Date.UTC(Number(toYmd.slice(0, 4)), Number(toYmd.slice(5, 7)) - 1, Number(toYmd.slice(8, 10)));
  return Math.round((b - a) / 86_400_000);
}

export interface EconomicBuildOptions {
  readonly events: readonly CanonicalIncomeEvent[];
  readonly referenceDate: string;
  readonly scopeCurrency?: string;
  readonly economicByAssetId?: ReadonlyMap<string, AssetEconomicInput>;
  readonly assetClassById?: ReadonlyMap<string, string>;
  readonly tickerByAssetId?: ReadonlyMap<string, string>;
  /** APP-26H-R2 — proposed (not applied) analytical classification per asset. */
  readonly proposalByAssetId?: ReadonlyMap<string, { readonly proposedClass: string; readonly quality: string }>;
}

const NA = (key: string, reasonCode: string, reason: string): EconomicMetric => ({
  key,
  valuePercent: null,
  quality: 'NOT_APPLICABLE',
  numerator: null,
  denominator: null,
  basis: null,
  reasonCode,
  reason,
});

export function buildPortfolioEconomicSnapshot(opts: EconomicBuildOptions): PortfolioEconomicSnapshot {
  const classOf = (assetId: string): string => opts.assetClassById?.get(assetId) ?? 'NOT_CLASSIFIED';
  const cur = (opts.scopeCurrency ?? 'BRL').toUpperCase() as Currency;
  const refMonth = opts.referenceDate.slice(0, 7);
  const ttmStartIdx = ymIndex(refMonth) - 11;
  const ttmComps: string[] = [];
  for (let i = 0; i < 12; i++) {
    const y = Math.floor((ttmStartIdx + i) / 12);
    const m = ((ttmStartIdx + i) % 12) + 1;
    ttmComps.push(fmtYM(y, m));
  }
  const ttmStart = ttmComps[0]!;
  const ttmEndMonth = refMonth;

  const inScope = opts.events.filter(
    (e) => e.productStatus !== null && e.status !== 'CANCELLED' && e.currency === cur,
  );
  const receivedAll = inScope.filter((e) => e.productStatus === 'RECEIVED' && e.paymentDate !== null);
  const coverageCtx: CoverageResolutionContext = {
    scopeCurrency: cur,
    receivedEvents: receivedAll,
    sourceCoverageRanges: deriveSourceCoverageRangesFromEvents(inScope, cur),
  };
  const ttmQuality: IncomeDataQualityStatus = resolveTtmCoverageQuality(ttmComps, coverageCtx);
  const ttmReceived = receivedAll.filter((e) => {
    const c = e.paymentDate!.slice(0, 7);
    return c >= ttmStart && c <= ttmEndMonth && e.paymentDate! <= opts.referenceDate;
  });

  // Universe: assets with TTM income ∪ assets with economic input (open positions)
  const assetIds = new Set<string>([
    ...ttmReceived.map((e) => e.assetId),
    ...(opts.economicByAssetId ? [...opts.economicByAssetId.keys()] : []),
  ]);
  const tickerOf = new Map<string, string>(opts.tickerByAssetId ?? []);
  for (const e of inScope) if (!tickerOf.has(e.assetId)) tickerOf.set(e.assetId, e.ticker);

  const rows: AssetEconomicRow[] = [];
  let costKnownCount = 0;
  let quoteValidCount = 0;
  let perUnitProvenCount = 0;
  let corporateReconciledCount = 0;
  let openCount = 0;

  for (const assetId of [...assetIds].sort()) {
    const econ = opts.economicByAssetId?.get(assetId);
    const evts = ttmReceived.filter((e) => e.assetId === assetId);
    const ttmNet = evts.reduce((acc, e) => addM(acc, e.netAmount, cur), '0');
    const quantityNow = econ?.quantityNow ?? null;
    const qtyPositive = quantityNow !== null && Money.from(quantityNow, cur).isPositive();
    const positionStatus: AssetEconomicRow['positionStatus'] = !econ
      ? 'UNKNOWN'
      : quantityNow === null
        ? 'UNKNOWN'
        : qtyPositive
          ? 'OPEN'
          : 'CLOSED';
    // APP-26H-R1/R01-R02: canonical asset currency is independent of scope.
    // An asset in another currency is OUT_OF_CURRENCY_SCOPE — never a missing
    // or invalid quote in the selected scope, and excluded from its denominators.
    const assetCurrency = String(econ?.assetCurrency ?? econ?.costCurrency ?? cur).toUpperCase();
    const outOfCurrencyScope = assetCurrency !== cur;
    if (positionStatus === 'OPEN' && !outOfCurrencyScope) openCount += 1;

    const costKnown =
      !outOfCurrencyScope &&
      econ?.costStatus === 'KNOWN' && econ.averageCost !== null && econ.averageCost !== undefined &&
      Money.from(econ.averageCost, cur).isPositive() && econ.costCurrency === cur;
    if (costKnown) costKnownCount += 1;

    // Quote structural validity vs freshness vs temporal proof (APP-26H/H03 +
    // APP-26H-R1/R03). Freshness/proof are informational for out-of-scope assets
    // (computed in their own currency) but never enter scope metrics/counts.
    const quote = econ?.quote ?? null;
    const temporal = classifyQuoteTemporal(quote, opts.referenceDate, outOfCurrencyScope ? assetCurrency : cur);
    const freshness = temporal.freshness;
    const quoteStructurallyValid =
      freshness === 'FRESH' || freshness === 'EFFECTIVE_DATE_UNVERIFIED' || freshness === 'STALE';
    const quoteValid = quoteStructurallyValid && !outOfCurrencyScope;
    const quoteDateUnproven = temporal.temporalState === 'EFFECTIVE_DATE_UNVERIFIED';
    if (quoteValid) quoteValidCount += 1;

    const marketValue =
      quoteValid && quantityNow !== null ? mulQ(quantityNow, quote!.close) : null;

    // Per-unit TTM income with corporate adjustment (fail-closed).
    // APP-26G-HV01-R1/G01-G02 audit finding: B3 JCP amountPerUnit is a GROSS unit
    // value while netAmount is the NET credited value (ratio ~1.16-1.22) — mixing
    // them overstates per-unit income. Canonical NET per-unit is therefore derived
    // from the proven pair (netAmount, eligibleQuantity of the same event), never
    // from current quantity and never from the source amountPerUnit blindly.
    let perUnitBlocked: { code: string; reason: string } | null = null;
    let perUnitNet: string | null = null;
    let perUnitBasis: string | null = null;
    if (evts.length > 0) {
      const corp = econ?.corporateEvents ?? [];
      let acc = '0';
      let proven = true;
      for (const e of evts) {
        if (e.eligibleQuantity === null || e.eligibleQuantity === undefined || !Money.from(e.eligibleQuantity, cur).isPositive()) {
          perUnitBlocked = { code: 'PER_UNIT_INCOME_NOT_PROVEN', reason: 'Quantidade elegível histórica não comprovada para todos os eventos TTM deste ativo.' };
          proven = false;
          break;
        }
        let adjPerUnit = divQ(e.netAmount, e.eligibleQuantity);
        for (const c of corp) {
          if (c.tradeDate <= e.paymentDate! || c.tradeDate > opts.referenceDate) continue;
          if (c.kind === 'SPLIT') {
            if (c.factor === null) { perUnitBlocked = { code: 'CORPORATE_FACTOR_MISSING', reason: 'Fator de desdobramento não comprovado para ajuste da base por unidade.' }; proven = false; break; }
            adjPerUnit = divQ(adjPerUnit, c.factor);
          } else if (c.kind === 'REVERSE_SPLIT') {
            if (c.factor === null) { perUnitBlocked = { code: 'CORPORATE_FACTOR_MISSING', reason: 'Fator de grupamento não comprovado para ajuste da base por unidade.' }; proven = false; break; }
            adjPerUnit = mulQ(adjPerUnit, c.factor);
          } else {
            perUnitBlocked = { code: 'CORPORATE_ACTION_UNRECONCILED', reason: 'Evento corporativo posterior ao provento sem reconciliação de base por unidade comprovada.' };
            proven = false;
            break;
          }
        }
        if (!proven) break;
        acc = addM(acc, adjPerUnit, cur);
      }
      if (proven) {
        perUnitNet = acc;
        perUnitBasis = 'NET';
        perUnitProvenCount += 1;
        corporateReconciledCount += 1;
      }
    }

    const partialQuality = ttmQuality !== 'COMPLETE';

    // Yield on Cost (current position, per-unit basis) — §8.2
    let yieldOnCost: EconomicMetric;
    if (positionStatus === 'OPEN' && outOfCurrencyScope) {
      yieldOnCost = NA('YIELD_ON_COST', 'OUT_OF_CURRENCY_SCOPE', `Ativo denominado em ${assetCurrency}; fora do escopo ${cur} selecionado (sem conversão cambial).`);
    } else if (positionStatus !== 'OPEN') {
      yieldOnCost = NA('YIELD_ON_COST', 'POSITION_NOT_OPEN', 'Yield on Cost exige posição atual aberta; ativo encerrado ou situação indeterminada.');
    } else if (!costKnown) {
      yieldOnCost = NA('YIELD_ON_COST', 'COST_BASIS_UNKNOWN_OR_INCOMPLETE', 'Custo histórico insuficiente para calcular este indicador (custo médio atual desconhecido ou incompleto).');
    } else if (econ?.economicUnitCompatibility === 'UNPROVEN' && perUnitNet !== null) {
      yieldOnCost = {
        ...NA('YIELD_ON_COST', 'ECONOMIC_UNIT_COMPATIBILITY_UNPROVEN', 'Yield on Cost indisponível: a compatibilidade entre a unidade histórica dos proventos e a unidade econômica atual ainda não foi comprovada.'),
        previousUnverifiedValuePercent: roundDecimalHalfUp(mulQ(divQ(perUnitNet, econ!.averageCost!), '100'), 4),
      };
    } else if (perUnitNet === null) {
      yieldOnCost = NA('YIELD_ON_COST', perUnitBlocked?.code ?? 'PER_UNIT_INCOME_NOT_PROVEN', perUnitBlocked?.reason ?? 'Proventos por unidade TTM não comprovados.');
    } else {
      yieldOnCost = {
        key: 'YIELD_ON_COST',
        valuePercent: roundDecimalHalfUp(mulQ(divQ(perUnitNet, econ!.averageCost!), '100'), 4),
        quality: partialQuality ? 'PARTIAL' : 'COMPLETE',
        numerator: perUnitNet,
        denominator: econ!.averageCost,
        basis: `Proventos por unidade TTM ajustados (${perUnitBasis}) / custo médio atual por unidade`,
        reasonCode: null,
        reason: partialQuality ? 'Cobertura TTM parcial — rendimento histórico registrado parcial.' : null,
      };
    }

    // Dividend Yield per unit — §9
    let dividendYield: EconomicMetric;
    if (positionStatus === 'OPEN' && outOfCurrencyScope) {
      dividendYield = NA('DIVIDEND_YIELD_PER_UNIT', 'OUT_OF_CURRENCY_SCOPE', `Ativo denominado em ${assetCurrency}; fora do escopo ${cur} selecionado (sem conversão cambial).`);
    } else if (perUnitNet === null && evts.length > 0) {
      dividendYield = NA('DIVIDEND_YIELD_PER_UNIT', perUnitBlocked?.code ?? 'PER_UNIT_INCOME_NOT_PROVEN', perUnitBlocked?.reason ?? 'Proventos por unidade TTM não comprovados.');
    } else if (perUnitNet === null) {
      dividendYield = NA('DIVIDEND_YIELD_PER_UNIT', 'NO_RECEIVED_INCOME_IN_WINDOW', 'Nenhum provento recebido na janela TTM para este ativo.');
    } else if (econ?.economicUnitCompatibility === 'UNPROVEN') {
      // APP-26H-R1-HV01/HV07 fail-closed: dated label never rescues DY whose
      // economic unit bridge is unproven. Would-be value kept only as audit.
      dividendYield = {
        ...NA('DIVIDEND_YIELD_PER_UNIT', 'ECONOMIC_UNIT_COMPATIBILITY_UNPROVEN', 'Dividend Yield indisponível: a compatibilidade entre a unidade histórica dos proventos e a unidade atual da cotação ainda não foi comprovada.'),
        previousUnverifiedValuePercent: quoteValid
          ? roundDecimalHalfUp(mulQ(divQ(perUnitNet, quote!.close), '100'), 4)
          : null,
      };
    } else if (!quoteValid) {
      dividendYield = NA('DIVIDEND_YIELD_PER_UNIT', freshness === 'MISSING' ? 'QUOTE_MISSING' : freshness === 'FUTURE_DATED' ? 'QUOTE_FUTURE_DATED' : 'QUOTE_INVALID', 'Cotação canônica válida não comprovada para Dividend Yield.');
    } else {
      dividendYield = {
        key: 'DIVIDEND_YIELD_PER_UNIT',
        valuePercent: roundDecimalHalfUp(mulQ(divQ(perUnitNet, quote!.close), '100'), 4),
        quality: partialQuality || freshness !== 'FRESH' ? 'PARTIAL' : 'COMPLETE',
        numerator: perUnitNet,
        denominator: quote!.close,
        basis: `Proventos por unidade TTM ajustados (${perUnitBasis}) / cotação ${quote!.provider} de ${quote!.tradingDate}`,
        reasonCode: null,
        reason: [
          partialQuality ? 'Cobertura TTM parcial — DY histórico registrado parcial.' : null,
          quoteDateUnproven
            ? 'Atualidade não comprovada: data efetiva da cotação não verificável nesta projeção (sem calendário autoritativo local) — DY datado, não atual.'
            : null,
          freshness === 'STALE' ? 'Cotação histórica estruturalmente válida, porém desatualizada — DY datado, não atual.' : null,
        ]
          .filter(Boolean)
          .join(' ') || null,
      };
    }

    // Income on market value (per asset; portfolio aggregates below)
    let incomeOnMarketValue: EconomicMetric;
    if (positionStatus === 'OPEN' && outOfCurrencyScope) {
      incomeOnMarketValue = NA('INCOME_ON_MARKET_VALUE', 'OUT_OF_CURRENCY_SCOPE', `Ativo denominado em ${assetCurrency}; fora do escopo ${cur} selecionado (sem conversão cambial).`);
    } else if (positionStatus !== 'OPEN') {
      incomeOnMarketValue = NA('INCOME_ON_MARKET_VALUE', 'POSITION_NOT_OPEN', 'Renda sobre patrimônio exige posição atual aberta.');
    } else if (marketValue === null || Money.from(marketValue, cur).isZero()) {
      incomeOnMarketValue = NA('INCOME_ON_MARKET_VALUE', 'MARKET_VALUE_NOT_PROVEN', 'Patrimônio de mercado não comprovado (cotação válida ausente).');
    } else {
      const heldTtm = positionStatus === 'OPEN' ? ttmNet : '0';
      incomeOnMarketValue = {
        key: 'INCOME_ON_MARKET_VALUE',
        valuePercent: roundDecimalHalfUp(mulQ(divQ(heldTtm, marketValue), '100'), 4),
        quality: partialQuality ? 'PARTIAL' : 'COMPLETE',
        numerator: heldTtm,
        denominator: marketValue,
        basis: 'Proventos recebidos TTM do ativo / valor de mercado atual da posição (indicador retrospectivo descritivo)',
        reasonCode: null,
        reason: partialQuality ? 'Cobertura TTM parcial.' : null,
      };
    }

    const gapReasons: import('./types').EconomicGapCode[] = [];
    if (positionStatus === 'OPEN' && outOfCurrencyScope) {
      gapReasons.push('OUT_OF_CURRENCY_SCOPE');
    } else {
      if (!costKnown && positionStatus === 'OPEN') gapReasons.push('COST_UNKNOWN');
      if (freshness === 'MISSING') gapReasons.push('NO_QUOTE');
      if (freshness === 'STALE') gapReasons.push('QUOTE_STALE');
      if (freshness === 'EFFECTIVE_DATE_UNVERIFIED') gapReasons.push('QUOTE_FRESHNESS_UNPROVEN');
      if (freshness === 'INVALID' || freshness === 'FUTURE_DATED') gapReasons.push('QUOTE_INCONSISTENT');
    }
    if (evts.length > 0 && perUnitNet === null) gapReasons.push('PER_UNIT_NOT_PROVEN');
    if (econ?.economicUnitCompatibility === 'UNPROVEN' && perUnitNet !== null) gapReasons.push('ECONOMIC_UNIT_UNPROVEN');
    if (perUnitBlocked?.code === 'CORPORATE_ACTION_UNRECONCILED' || perUnitBlocked?.code === 'CORPORATE_FACTOR_MISSING') {
      gapReasons.push('CORPORATE_PENDING');
    }
    if (classOf(assetId) === 'NOT_CLASSIFIED') gapReasons.push('CLASSIFICATION_UNKNOWN');
    if (positionStatus !== 'OPEN') gapReasons.push('POSITION_NOT_OPEN');

    rows.push(
      Object.freeze({
        assetId,
        ticker: tickerOf.get(assetId) ?? '',
        assetClass: opts.assetClassById?.get(assetId) ?? 'NOT_CLASSIFIED',
        proposedAssetClass: opts.proposalByAssetId?.get(assetId)?.proposedClass ?? null,
        classificationQuality: opts.proposalByAssetId?.get(assetId)?.quality ?? null,
        currency: cur,
        assetCurrency,
        outOfCurrencyScope,
        positionStatus,
        quantityNow,
        averageCost: econ?.averageCost ?? null,
        totalCost: econ?.totalCost ?? null,
        costStatus: econ?.costStatus ?? 'UNKNOWN',
        quoteClose: quoteValid ? quote!.close : null,
        quoteDate: quoteValid ? quote!.tradingDate : null,
        quoteProvider: quoteValid ? quote!.provider : null,
        quoteFreshness: freshness,
        quoteTemporalState: temporal.temporalState,
        quoteAgeDays: temporal.ageDays,
        quoteEffectiveDateProven: temporal.effectiveDateProven,
        quoteCapturedAt: quote?.capturedAt ?? null,
        quoteProviderSymbol: quote?.providerSymbol ?? null,
        quoteCapturedAfterReference:
          quote?.capturedAt ? quote.capturedAt.slice(0, 10) > opts.referenceDate : null,
        marketValue,
        ttmReceivedNet: ttmNet,
        ttmPerUnitNet: perUnitNet,
        perUnitBasis,
        yieldOnCost,
        dividendYield,
        incomeOnMarketValue,
        gapReasons: Object.freeze(gapReasons),
      }),
    );
  }

  rows.sort((a, b) => (a.ticker < b.ticker ? -1 : a.ticker > b.ticker ? 1 : a.assetId < b.assetId ? -1 : 1));

  // Consolidated YoC (§8.3): weighted by eligible current cost — never average of percents.
  const yocEligible = rows.filter((r) => r.yieldOnCost.valuePercent !== null);
  let yocNumerator = '0';
  let yocDenominator = '0';
  for (const r of yocEligible) {
    const econ = opts.economicByAssetId!.get(r.assetId)!;
    yocNumerator = addM(yocNumerator, mulQ(r.ttmPerUnitNet!, r.quantityNow!), cur);
    yocDenominator = addM(yocDenominator, mulQ(econ.averageCost!, r.quantityNow!), cur);
  }
  const totalKnownCost = rows
    .filter((r) => !r.outOfCurrencyScope && r.costStatus === 'KNOWN' && r.totalCost !== null)
    .reduce((acc, r) => addM(acc, r.totalCost!, cur), '0');
  const yocConsolidated = {
    ...(yocEligible.length > 0 && !Money.from(yocDenominator, cur).isZero()
      ? {
          key: 'YIELD_ON_COST_CONSOLIDATED',
          valuePercent: roundDecimalHalfUp(mulQ(divQ(yocNumerator, yocDenominator), '100'), 4),
          quality: (ttmQuality === 'COMPLETE' && yocEligible.length === rows.filter((r) => r.positionStatus === 'OPEN' && !r.outOfCurrencyScope).length
            ? 'COMPLETE'
            : 'PARTIAL') as 'PARTIAL' | 'COMPLETE',
          numerator: yocNumerator,
          denominator: yocDenominator,
          basis: 'Σ(provento/unidade TTM ajustado × quantidade atual) / Σ(custo médio atual × quantidade atual) somente dos ativos elegíveis',
          reasonCode: null,
          reason: 'Consolidado sobre subconjunto elegível — ver cobertura de custo.' ,
        }
      : NA('YIELD_ON_COST_CONSOLIDATED', 'NO_ELIGIBLE_COST_BASE', 'Nenhum ativo com base econômica completa para Yield on Cost consolidado.')),
    eligibleAssetsCount: yocEligible.length,
    excludedAssetsCount: rows.length - yocEligible.length,
    eligibleCostBase: yocEligible.length > 0 ? yocDenominator : null,
    costCoveragePercent:
      Money.from(totalKnownCost, cur).isPositive() && yocEligible.length > 0
        ? roundDecimalHalfUp(mulQ(divQ(yocDenominator, totalKnownCost), '100'), 4)
        : null,
  };

  // Income on current patrimony (portfolio views A/B — complete denominator required)
  // APP-26H-R1/R10: denominator is the in-scope currency universe only; foreign-
  // currency positions are never missing pieces of this scope's patrimony.
  const openRows = rows.filter((r) => r.positionStatus === 'OPEN' && !r.outOfCurrencyScope);
  const allOpenQuoted =
    openRows.length > 0 && openRows.every((r) => r.marketValue !== null && !Money.from(r.marketValue, cur).isZero());
  const patrimony = openRows.reduce((acc, r) => addM(acc, r.marketValue ?? '0', cur), '0');
  const ttmTotal = receivedAll
    .filter((e) => e.paymentDate!.slice(0, 7) >= ttmStart && e.paymentDate!.slice(0, 7) <= ttmEndMonth && e.paymentDate! <= opts.referenceDate)
    .reduce((acc, e) => addM(acc, e.netAmount, cur), '0');
  const ttmHeldOnly = rows
    .filter((r) => r.positionStatus === 'OPEN' && !r.outOfCurrencyScope)
    .reduce((acc, r) => addM(acc, r.ttmReceivedNet, cur), '0');
  const openQuoteDates = openRows.map((r) => r.quoteDate).filter((d): d is string => d !== null).sort();
  const quoteDateSpreadDays =
    openQuoteDates.length > 1 ? daysBetweenCivil(openQuoteDates[0]!, openQuoteDates[openQuoteDates.length - 1]!) : 0;
  const anyStaleQuote = openRows.some((r) => r.quoteFreshness === 'STALE');
  const anyUnprovenQuote = openRows.some((r) => r.quoteTemporalState === 'EFFECTIVE_DATE_UNVERIFIED');
  const patrimonyMetric = (key: string, numerator: string): EconomicMetric => {
    if (openRows.length === 0) return NA(key, 'NO_OPEN_POSITIONS', 'Nenhuma posição aberta no escopo.');
    if (!allOpenQuoted) return NA(key, 'QUOTE_COVERAGE_INCOMPLETE', `Patrimônio atual incompleto: cotações válidas para subconjunto das posições abertas (${openRows.filter((r) => r.marketValue !== null).length} de ${openRows.length}).`);
    if (Money.from(patrimony, cur).isZero()) return NA(key, 'ZERO_DENOMINATOR', 'Patrimônio atual igual a zero — indicador indefinido.');
    const heterogeneous = anyStaleQuote || anyUnprovenQuote || quoteDateSpreadDays > 30;
    const reasons: string[] = [];
    if (ttmQuality !== 'COMPLETE') reasons.push('Cobertura TTM parcial — razão descritiva retrospectiva.');
    if (anyUnprovenQuote) {
      reasons.push('Atualidade não comprovada em parte das cotações (data efetiva não verificável nesta projeção) — patrimônio de referência datado, não atual comprovado.');
    }
    if (heterogeneous && !anyUnprovenQuote) {
      reasons.push(
        `Cotações com datas heterogêneas/antigas (intervalo de ${quoteDateSpreadDays} dias${openQuoteDates[0] ? `, de ${openQuoteDates[0]} a ${openQuoteDates[openQuoteDates.length - 1]}` : ''}) — patrimônio de referência datado, não necessariamente contemporâneo.`,
      );
    }
    return {
      key,
      valuePercent: roundDecimalHalfUp(mulQ(divQ(numerator, patrimony), '100'), 4),
      quality: ttmQuality === 'COMPLETE' && !heterogeneous ? 'COMPLETE' : 'PARTIAL',
      numerator,
      denominator: patrimony,
      basis: heterogeneous
        ? 'Proventos recebidos TTM / patrimônio de mercado com cotações de datas heterogêneas (referência datada por ativo)'
        : 'Proventos recebidos TTM / patrimônio de mercado atual (posições abertas com cotação válida)',
      reasonCode: null,
      reason: reasons.length ? reasons.join(' ') : null,
    };
  };
  const incomeOnCurrentPatrimonyTotal = patrimonyMetric('INCOME_ON_CURRENT_PATRIMONY_TOTAL', ttmTotal);
  const incomeOnCurrentPatrimonyHeldAssets = patrimonyMetric('INCOME_ON_CURRENT_PATRIMONY_HELD_ASSETS', ttmHeldOnly);

  const knownCostValue = rows
    .filter((r) => !r.outOfCurrencyScope && r.costStatus === 'KNOWN' && r.totalCost !== null)
    .reduce((acc, r) => addM(acc, r.totalCost!, cur), '0');
  const allCostValue = rows
    .filter((r) => !r.outOfCurrencyScope)
    .reduce((acc, r) => addM(acc, r.totalCost ?? '0', cur), '0');

  return Object.freeze({
    currency: cur,
    referenceDate: opts.referenceDate,
    ttmWindowStart: `${ttmStart}-01`,
    ttmWindowEnd: refMonth,
    ttmCoverageQuality: ttmQuality,
    rows: Object.freeze(rows),
    yieldOnCostConsolidated: Object.freeze(yocConsolidated),
    incomeOnCurrentPatrimonyTotal,
    incomeOnCurrentPatrimonyHeldAssets,
    coverage: {
      openPositionsCount: openCount,
      costKnownCount,
      // Honest denominator: if any OPEN position lacks a known total cost, the
      // portfolio cost total is unknown -> coverage by value is null (never a
      // misleading 100% computed only over the known subset).
      costKnownByValuePercent:
        rows.some((r) => !r.outOfCurrencyScope && r.positionStatus === 'OPEN' && r.totalCost === null)
          ? null
          : Money.from(allCostValue, cur).isPositive()
            ? roundDecimalHalfUp(mulQ(divQ(knownCostValue, allCostValue), '100'), 4)
            : null,
      quoteValidCount,
      quoteUpdatedCount: rows.filter((r) => !r.outOfCurrencyScope && r.positionStatus === 'OPEN' && r.quoteFreshness === 'FRESH').length,
      quoteStaleCount: rows.filter((r) => !r.outOfCurrencyScope && r.positionStatus === 'OPEN' && r.quoteFreshness === 'STALE').length,
      quoteUnverifiedCount: rows.filter((r) => !r.outOfCurrencyScope && r.positionStatus === 'OPEN' && r.quoteFreshness === 'EFFECTIVE_DATE_UNVERIFIED').length,
      quoteInconsistentCount: rows.filter((r) => !r.outOfCurrencyScope && r.positionStatus === 'OPEN' && (r.quoteFreshness === 'INVALID' || r.quoteFreshness === 'FUTURE_DATED')).length,
      outOfCurrencyScopeOpenCount: rows.filter((r) => r.outOfCurrencyScope && r.positionStatus === 'OPEN').length,
      quoteMissingCount: rows.filter((r) => !r.outOfCurrencyScope && r.positionStatus === 'OPEN' && r.quoteFreshness === 'MISSING').length,
      quoteInvalidCount: rows.filter((r) => !r.outOfCurrencyScope && r.positionStatus === 'OPEN' && r.quoteFreshness === 'INVALID').length,
      quoteFutureDatedCount: rows.filter((r) => !r.outOfCurrencyScope && r.positionStatus === 'OPEN' && r.quoteFreshness === 'FUTURE_DATED').length,
      quoteCurrentExpectedCount: rows.filter((r) => !r.outOfCurrencyScope && r.positionStatus === 'OPEN' && r.quoteTemporalState === 'CURRENT_EXPECTED_SESSION').length,
      perUnitProvenCount,
      corporateReconciledCount,
      payingAssetsTtmCount: new Set(ttmReceived.map((e) => e.assetId)).size,
      classificationKnownCount: rows.filter((r) => r.assetClass !== 'NOT_CLASSIFIED').length,
      assetsInScopeCount: rows.length,
    },
  });
}
