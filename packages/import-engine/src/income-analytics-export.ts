/**
 * APP-26F — Analytics XLSX workbook builder (pure, zero I/O).
 * Receives the canonical analytics projection (already computed server-side)
 * and renders sheets: Resumo, Evolução mensal, Evolução anual, Ranking,
 * Composição, Calendário, Qualidade. Unknown values stay blank.
 */
import ExcelJS from 'exceljs';
import type { IncomeAnalytics } from '@atlas/income-engine';

export interface IncomeAnalyticsExportPayload {
  readonly portfolioName: string | null;
  readonly generatedAt: string;
  readonly referenceDate: string;
  readonly currency: string;
  readonly periodFrom: string;
  readonly periodTo: string;
  readonly preset: string;
  readonly totalReceivedNet: string;
  readonly paymentCount: number;
  readonly payingAssetsCount: number;
  readonly monthlyAverage: IncomeAnalytics['monthlyAverage'];
  readonly bestMonth: IncomeAnalytics['bestMonth'];
  readonly trailing12Months: IncomeAnalytics['trailing12Months'];
  readonly monthlySeries: IncomeAnalytics['monthlySeries'];
  readonly annualSeries: IncomeAnalytics['annualSeries'];
  readonly ranking: IncomeAnalytics['ranking'];
  readonly compositionByType: IncomeAnalytics['compositionByType'];
  readonly compositionByClass: IncomeAnalytics['compositionByClass'];
  readonly concentration: IncomeAnalytics['concentration'];
  readonly regularity: IncomeAnalytics['regularity'];
  readonly regularityHeatmap: IncomeAnalytics['regularityHeatmap'];
  readonly calendar: IncomeAnalytics['calendar'];
  readonly quality: IncomeAnalytics['quality'];
  readonly returns: IncomeAnalytics['returns'];
  /** APP-26G economic snapshot (optional for backward-compatible payloads). */
  readonly economic?: import('@atlas/income-engine').PortfolioEconomicSnapshot | null;
  /** APP-26H-R2 taxonomy preview (optional; preview is simulation, never applied). */
  readonly taxonomy?: {
    readonly counts: { readonly totalAssets: number; readonly loadedClassifications: number; readonly authoritativeConfirmed: number; readonly proposedEconomicReclassifications: number; readonly legacyUnreviewed: number };
    readonly proposals: readonly { readonly ticker: string; readonly appliedClass: string; readonly proposedClass: string; readonly regulatoryCategory: string | null; readonly quality: string; readonly reviewStatus: string }[];
    readonly preview: {
      readonly applied: readonly { readonly currency: string; readonly assetClass: string; readonly receivedNetTotal: string; readonly marketValueTotal: string | null; readonly assetCount: number }[];
      readonly simulated: readonly { readonly currency: string; readonly assetClass: string; readonly receivedNetTotal: string; readonly marketValueTotal: string | null; readonly assetCount: number }[];
    };
    readonly periods?: readonly {
      readonly key: string;
      readonly label: string;
      readonly applied: readonly { readonly currency: string; readonly assetClass: string; readonly receivedNetTotal: string; readonly marketValueTotal: string | null; readonly assetCount: number }[];
      readonly simulated: readonly { readonly currency: string; readonly assetClass: string; readonly receivedNetTotal: string; readonly marketValueTotal: string | null; readonly assetCount: number }[];
      readonly totalAppliedBRL: string;
      readonly totalSimulatedBRL: string;
    }[];
  } | null;
  /** APP-26I passive income projection (optional; estimates, never facts). */
  readonly projection?: {
    readonly currency: string;
    readonly referenceDate: string;
    readonly horizonMonths: number;
    readonly summary: {
      readonly eligibleAssets: number;
      readonly projectedAssets: number;
      readonly insufficientAssets: number;
      readonly announcedKnownTotal: string;
      readonly projectedTotals: { readonly conservative: string | null; readonly base: string | null; readonly upper: string | null };
      readonly realizedLast12Months: string;
    };
    readonly assets: readonly {
      readonly ticker: string;
      readonly appliedClass: string;
      readonly method: string;
      readonly quality: string;
      readonly announcedKnownTotal: string;
      readonly projectedByScenario: { readonly conservative: string | null; readonly base: string | null; readonly upper: string | null };
      readonly limitations: readonly string[];
    }[];
  } | null;
  /** APP-26J reinvestment simulation (optional; hypothetical, never facts). */
  readonly simulation?: {
    readonly assumptions: { readonly referenceDate: string; readonly currency: string; readonly horizonMonths: number; readonly scenario: string; readonly reinvestmentRatePercent: string; readonly strategy: string; readonly granularity: string; readonly pricePolicy: string };
    readonly inputFingerprint: string;
    readonly totals: { readonly initialInvestedValue: string; readonly finalVirtualWealth: string; readonly cumulativeIncome: string; readonly cumulativeReinvested: string; readonly cumulativeWithdrawn: string; readonly finalCash: string };
    readonly months: readonly { readonly period: string; readonly income: string; readonly reinvested: string; readonly withdrawn: string; readonly contribution: string; readonly closingCash: string; readonly virtualWealth: string }[];
    readonly assets: readonly { readonly ticker: string; readonly appliedClass: string; readonly initialQuantity: string; readonly finalQuantity: string; readonly unitsAdded: string; readonly totalIncomeSimulated: string; readonly finalMarketValue: string }[];
  } | null;
  /** APP-26K financial goal evaluation (optional; hypothetical). */
  readonly goal?: {
    readonly goalType: string;
    readonly targetAmount: string;
    readonly currency: string;
    readonly referenceDate: string;
    readonly horizonMonths: number;
    readonly sustainabilityRule: string;
    readonly status: string;
    readonly firstCrossingPeriod: string | null;
    readonly sustainablePeriod: string | null;
    readonly gapAtEnd: string | null;
    readonly finalMetric: string | null;
    readonly fingerprint: string;
    readonly months: readonly { readonly period: string; readonly income: string; readonly trailing12Average: string | null; readonly virtualWealth: string; readonly firstCrossing: boolean; readonly sustainable: boolean }[];
  } | null;
  /** APP-26H-R3 income coverage matrix (optional). */
  readonly incomeCoverage?: {
    readonly assets: readonly { readonly ticker: string; readonly appliedClass: string; readonly hasCanonicalPaid: boolean; readonly hasProviderCoverage: boolean; readonly hasFutureCoverage: boolean; readonly coverageStatus: string; readonly gapReasons: readonly string[]; readonly futureEventCount: number; readonly pastDueEventCount: number; readonly conflictCount: number; readonly lastCanonicalPaymentDate: string | null }[];
    readonly summary: { readonly totalAssets: number; readonly withCanonicalPaid: number; readonly withProviderCoverage: number; readonly completeForScope: number; readonly partial: number; readonly none: number; readonly futureEvents: number; readonly pastDueUnconfirmed: number; readonly conflicts: number; readonly duplicatesAvoided: number };
  } | null;
}

function sanitizeCell(value: string): string {
  return /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
}
function dec(value: string | null): number | string | null {
  if (value === null) return null;
  const digits = value.replace(/[^0-9]/g, '').replace(/^0+/, '');
  if (digits.length > 15) return value;
  const n = Number(value);
  return Number.isFinite(n) ? n : value;
}
function dateCell(iso: string | null): Date | null {
  if (!iso) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  return m ? new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))) : null;
}

export async function buildIncomeAnalyticsWorkbook(payload: IncomeAnalyticsExportPayload): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Atlas Invest';
  const moneyFmt = '#,##0.00';
  const pctFmt = '0.0000"%"';
  const bold = { font: { bold: true } };

  const resumo = wb.addWorksheet('Resumo');
  resumo.columns = [{ header: 'Item', width: 42 }, { header: 'Valor', width: 30 }];
  resumo.getRow(1).font = bold.font;
  const ma = payload.monthlyAverage;
  const meta: Array<[string, string | number | null]> = [
    ['Carteira', payload.portfolioName ?? '—'],
    ['Data de geração', payload.generatedAt],
    ['Data de referência', payload.referenceDate],
    ['Moeda', payload.currency],
    ['Período analisado', `${payload.periodFrom} a ${payload.periodTo}`],
    ['Preset', payload.preset],
    ['Total recebido no período', dec(payload.totalReceivedNet)],
    ['Quantidade de pagamentos', payload.paymentCount],
    ['Ativos pagadores', payload.payingAssetsCount],
    ['Média mensal (tipo)', ma.kind],
    ['Média mensal (valor)', dec(ma.value)],
    ['Média mensal (denominador)', ma.denominatorMonths],
    ['Média mensal (fórmula)', ma.formula],
    ['Melhor mês observado', payload.bestMonth ? `${payload.bestMonth.competence} — ${payload.bestMonth.receivedNet}` : null],
    ['TTM janela', `${payload.trailing12Months.windowStart} a ${payload.trailing12Months.windowEnd}`],
    ['TTM recebido', dec(payload.trailing12Months.receivedNet)],
    ['TTM qualidade', payload.trailing12Months.dataQuality],
    ['TTM média (tipo)', payload.trailing12Months.monthlyAverageKind],
    ['TTM média (valor)', dec(payload.trailing12Months.monthlyAverageNet)],
    ['TTM média (denominador)', payload.trailing12Months.denominatorMonths],
  ];
  for (const [k, v] of meta) resumo.addRow([sanitizeCell(k), typeof v === 'string' ? sanitizeCell(v) : v]);

  const monthly = wb.addWorksheet('Evolução mensal');
  monthly.columns = [
    { header: 'Competência', width: 14 },
    { header: 'Recebido', width: 16 },
    { header: 'Acumulado registrado', width: 20 },
    { header: 'Pagamentos', width: 12 },
    { header: 'Ativos pagadores', width: 16 },
    { header: 'Qualidade', width: 18 },
  ];
  monthly.getRow(1).font = bold.font;
  for (const m of payload.monthlySeries) {
    monthly.addRow([sanitizeCell(m.competence), dec(m.receivedNet), dec(m.cumulativeReceivedNet), m.paymentCount, m.payingAssetsCount, sanitizeCell(m.dataQuality)]);
  }
  monthly.getColumn(2).numFmt = moneyFmt;
  monthly.getColumn(3).numFmt = moneyFmt;

  const annual = wb.addWorksheet('Evolução anual');
  annual.columns = [
    { header: 'Ano', width: 10 },
    { header: 'Recebido registrado', width: 20 },
    { header: 'Pagamentos', width: 12 },
    { header: 'Ativos pagadores', width: 16 },
    { header: 'Qualidade', width: 16 },
    { header: 'Comparável', width: 14 },
    { header: 'Motivo', width: 60 },
  ];
  annual.getRow(1).font = bold.font;
  for (const y of payload.annualSeries) {
    annual.addRow([y.year, dec(y.receivedNet), y.paymentCount, y.payingAssetsCount, sanitizeCell(y.dataQuality), y.comparable ? 'Sim' : 'Não', sanitizeCell(y.comparisonReason ?? '')]);
  }
  annual.getColumn(2).numFmt = moneyFmt;

  const ranking = wb.addWorksheet('Ranking');
  ranking.columns = [
    { header: 'Posição', width: 10 },
    { header: 'Ativo', width: 14 },
    { header: 'Classe', width: 22 },
    { header: 'Recebido', width: 16 },
    { header: 'Participação %', width: 16 },
    { header: 'Pagamentos', width: 12 },
    { header: 'Último pagamento', width: 16 },
  ];
  ranking.getRow(1).font = bold.font;
  payload.ranking.forEach((r, i) => {
    ranking.addRow([i + 1, sanitizeCell(r.ticker), sanitizeCell(r.assetClass), dec(r.receivedNet), dec(r.sharePercent), r.paymentCount, dateCell(r.lastPaymentDate)]);
  });
  ranking.getColumn(4).numFmt = moneyFmt;
  ranking.getColumn(5).numFmt = pctFmt;
  ranking.getColumn(7).numFmt = 'dd/mm/yyyy';

  const comp = wb.addWorksheet('Composição');
  comp.columns = [
    { header: 'Perspectiva', width: 16 },
    { header: 'Categoria', width: 34 },
    { header: 'Valor', width: 16 },
    { header: 'Participação %', width: 16 },
    { header: 'Eventos', width: 12 },
  ];
  comp.getRow(1).font = bold.font;
  for (const b of payload.compositionByType) comp.addRow(['Por tipo', sanitizeCell(b.label), dec(b.netTotal), dec(b.sharePercent), b.eventCount]);
  for (const b of payload.compositionByClass) comp.addRow(['Por classe', sanitizeCell(b.label), dec(b.netTotal), dec(b.sharePercent), b.eventCount]);
  comp.addRow([]);
  comp.addRow(['Concentração', 'Maior pagador %', dec(payload.concentration.top1SharePercent), null, null]);
  comp.addRow(['Concentração', 'Top 3 %', dec(payload.concentration.top3SharePercent), null, null]);
  comp.addRow(['Concentração', 'Top 5 %', dec(payload.concentration.top5SharePercent), null, null]);
  comp.addRow(['Concentração', 'Top 10 %', dec(payload.concentration.top10SharePercent), null, null]);
  comp.addRow(['Concentração', 'Ativos para 50%', payload.concentration.assetsFor50Percent, null, null]);
  comp.addRow(['Concentração', 'Ativos para 80%', payload.concentration.assetsFor80Percent, null, null]);
  comp.addRow(['Concentração', 'HHI (0-10000)', dec(payload.concentration.hhi), null, null]);
  comp.getColumn(3).numFmt = moneyFmt;

  const reg = wb.addWorksheet('Regularidade');
  reg.columns = [
    { header: 'Ativo', width: 14 },
    { header: 'Pagamentos', width: 12 },
    { header: 'Meses com pagamento', width: 20 },
    { header: 'Último pagamento', width: 16 },
    { header: 'Intervalos observados (meses)', width: 40 },
  ];
  reg.getRow(1).font = bold.font;
  for (const r of payload.regularity) {
    reg.addRow([sanitizeCell(r.ticker), r.paymentCount, r.monthsWithPayment, dateCell(r.lastPaymentDate), sanitizeCell(r.observedIntervalMonths.join(', '))]);
  }
  reg.getColumn(4).numFmt = 'dd/mm/yyyy';

  const heat = wb.addWorksheet('Mapa de regularidade');
  const heatCols = [
    { header: 'Ativo', width: 14 },
    ...payload.regularityHeatmap.competences.map((c) => ({ header: c, width: 13 })),
  ];
  heat.columns = heatCols;
  heat.getRow(1).font = bold.font;
  const stateLabel: Record<string, string> = {
    RECEIVED_COMPLETE: 'Recebido',
    RECEIVED_PARTIAL: 'Recebido (parcial)',
    NONE_COMPLETE: '—',
    NONE_PARTIAL: '?',
    INSUFFICIENT: 'sem cobertura',
  };
  for (const row of payload.regularityHeatmap.rows) {
    heat.addRow([sanitizeCell(row.ticker), ...row.cells.map((c) => sanitizeCell(stateLabel[c.state] ?? c.state))]);
  }

  const cal = wb.addWorksheet('Calendário');
  cal.columns = [
    { header: 'Competência', width: 14 },
    { header: 'Recebido', width: 16 },
    { header: 'Futuro registrado', width: 18 },
    { header: 'Vencido não confirmado', width: 22 },
    { header: 'Qualidade', width: 18 },
    { header: 'Eventos (ticker:bucket)', width: 60 },
  ];
  cal.getRow(1).font = bold.font;
  for (const m of payload.calendar.months) {
    cal.addRow([
      sanitizeCell(m.competence),
      dec(m.receivedNet),
      dec(m.futureNet),
      dec(m.pastDueUnconfirmedNet),
      sanitizeCell(m.dataQuality),
      sanitizeCell(m.events.map((e) => `${e.ticker}:${e.bucket}`).join('; ')),
    ]);
  }
  cal.addRow([`Sem data definida (${payload.calendar.undated.length})`, null, null, null, null, sanitizeCell(payload.calendar.undated.map((e) => e.ticker).join('; '))]);
  cal.getColumn(2).numFmt = moneyFmt;
  cal.getColumn(3).numFmt = moneyFmt;
  cal.getColumn(4).numFmt = moneyFmt;

  const qual = wb.addWorksheet('Qualidade');
  qual.columns = [{ header: 'Item', width: 44 }, { header: 'Valor', width: 30 }];
  qual.getRow(1).font = bold.font;
  const q = payload.quality;
  const qrows: Array<[string, string | number | null]> = [
    ['Meses completos', q.completeMonths],
    ['Meses parciais', q.partialMonths],
    ['Meses insuficientes', q.insufficientMonths],
    ['Qualidade geral do período', q.overallDataQuality],
    ['Eventos recebidos sem discriminação de bruto/imposto', q.undiscriminatedGrossCount],
    ['Provisionados sem data de pagamento', q.undatedProvisionedCount],
    ['Eventos em moeda estrangeira excluídos', q.foreignExcludedCount],
  ];
  for (const [k, v] of qrows) qual.addRow([sanitizeCell(k), v]);
  if (payload.economic) {
    const eco = wb.addWorksheet('Indicadores econômicos');
    eco.columns = [
      { header: 'Indicador', width: 36 },
      { header: 'Valor %', width: 16 },
      { header: 'Qualidade', width: 16 },
      { header: 'Numerador', width: 18 },
      { header: 'Denominador', width: 18 },
      { header: 'Motivo', width: 64 },
    ];
    eco.getRow(1).font = bold.font;
    const ecoRows = [payload.economic.yieldOnCostConsolidated, payload.economic.incomeOnCurrentPatrimonyTotal, payload.economic.incomeOnCurrentPatrimonyHeldAssets];
    for (const m of ecoRows) {
      eco.addRow([sanitizeCell(m.key), dec(m.valuePercent), sanitizeCell(m.quality), dec(m.numerator), dec(m.denominator), sanitizeCell(m.reason ?? '')]);
    }
    eco.addRow([]);
    eco.addRow(['Ativo', 'YoC %', 'DY %', 'Renda/patrimônio %', 'Custo médio', 'Cotação', 'Data cotação']).font = bold.font;
    for (const r of payload.economic.rows) {
      eco.addRow([
        sanitizeCell(r.ticker),
        dec(r.yieldOnCost.valuePercent),
        dec(r.dividendYield.valuePercent),
        dec(r.incomeOnMarketValue.valuePercent),
        dec(r.averageCost),
        dec(r.quoteClose),
        sanitizeCell(r.quoteDate ?? ''),
      ]);
    }
    const cov = wb.addWorksheet('Cobertura econômica');
    cov.columns = [{ header: 'Item', width: 48 }, { header: 'Valor', width: 30 }];
    cov.getRow(1).font = bold.font;
    const c = payload.economic.coverage;
    const covRows: Array<[string, string | number | null]> = [
      ['Posições abertas', c.openPositionsCount],
      ['Custo conhecido (ativos)', c.costKnownCount],
      ['Cobertura de custo por valor %', dec(c.costKnownByValuePercent)],
      ['Cotações válidas', c.quoteValidCount],
      ['Base por unidade comprovada (pagadores TTM)', c.perUnitProvenCount],
      ['Ativos pagadores TTM', c.payingAssetsTtmCount],
      ['Classificação conhecida', `${c.classificationKnownCount} de ${c.assetsInScopeCount}`],
    ];
    for (const [k, v] of covRows) cov.addRow([sanitizeCell(k), v]);
  }

  if (payload.taxonomy) {
    const tax = wb.addWorksheet('Taxonomia (preview)');
    tax.columns = [
      { header: 'Simulação de classificação — nenhuma alteração aplicada.', width: 80 },
      { header: '', width: 22 },
      { header: '', width: 22 },
      { header: '', width: 22 },
      { header: '', width: 22 },
    ];
    tax.getRow(1).font = bold.font;
    tax.addRow(['Ativos no universo', payload.taxonomy.counts.totalAssets]);
    tax.addRow(['Classificações carregadas', payload.taxonomy.counts.loadedClassifications]);
    tax.addRow(['Autoritativamente confirmadas', payload.taxonomy.counts.authoritativeConfirmed]);
    tax.addRow(['Reclassificações econômicas propostas', payload.taxonomy.counts.proposedEconomicReclassifications]);
    tax.addRow(['Legadas sem revisão autoritativa', payload.taxonomy.counts.legacyUnreviewed]);
    tax.addRow([]);
    tax.addRow(['Ticker', 'Classe aplicada', 'Classe proposta', 'Categoria regulatória', 'Qualidade', 'Revisão']).font = bold.font;
    for (const p of payload.taxonomy.proposals) {
      tax.addRow([sanitizeCell(p.ticker), sanitizeCell(p.appliedClass), sanitizeCell(p.proposedClass), sanitizeCell(p.regulatoryCategory ?? ''), sanitizeCell(p.quality), sanitizeCell(p.reviewStatus)]);
    }
    tax.addRow([]);
    tax.addRow(['Moeda', 'Classe', 'Visão', 'Recebido total', 'Patrimônio', 'Ativos']).font = bold.font;
    for (const b of payload.taxonomy.preview.applied) {
      tax.addRow([sanitizeCell(b.currency), sanitizeCell(b.assetClass), 'Aplicada', dec(b.receivedNetTotal), dec(b.marketValueTotal), b.assetCount]);
    }
    for (const b of payload.taxonomy.preview.simulated) {
      tax.addRow([sanitizeCell(b.currency), sanitizeCell(b.assetClass), 'Simulada', dec(b.receivedNetTotal), dec(b.marketValueTotal), b.assetCount]);
    }
    if (payload.taxonomy.periods) {
      tax.addRow([]);
      tax.addRow(['Período', 'Classe', 'Visão', 'Recebido BRL', 'Total BRL aplicado', 'Total BRL simulado']).font = bold.font;
      for (const per of payload.taxonomy.periods) {
        for (const b of per.applied.filter((x) => x.currency === 'BRL')) {
          tax.addRow([sanitizeCell(per.label), sanitizeCell(b.assetClass), 'Aplicada', dec(b.receivedNetTotal), dec(per.totalAppliedBRL), dec(per.totalSimulatedBRL)]);
        }
        for (const b of per.simulated.filter((x) => x.currency === 'BRL')) {
          tax.addRow([sanitizeCell(per.label), sanitizeCell(b.assetClass), 'Simulada', dec(b.receivedNetTotal), dec(per.totalAppliedBRL), dec(per.totalSimulatedBRL)]);
        }
      }
    }
  }

  if (payload.incomeCoverage) {
    const covInc = wb.addWorksheet('Cobertura de Proventos');
    covInc.columns = [
      { header: 'Ativo', width: 14 },
      { header: 'Classe aplicada', width: 18 },
      { header: 'Pago canônico', width: 14 },
      { header: 'Cobertura provider', width: 16 },
      { header: 'Cobertura futura', width: 16 },
      { header: 'Status', width: 20 },
      { header: 'Futuros', width: 10 },
      { header: 'Past-due', width: 10 },
      { header: 'Conflitos', width: 10 },
      { header: 'Último pagamento', width: 16 },
      { header: 'Gap', width: 40 },
    ];
    covInc.getRow(1).font = bold.font;
    const s = payload.incomeCoverage.summary;
    covInc.addRow(['Resumo', `${s.withCanonicalPaid}/${s.totalAssets} com pago canônico · ${s.withProviderCoverage} com provider · ${s.completeForScope} completos · ${s.partial} parciais · ${s.none} sem cobertura`]);
    covInc.addRow(['Futuros anunciados', s.futureEvents]);
    covInc.addRow(['Past-due não confirmados', s.pastDueUnconfirmed]);
    covInc.addRow(['Conflitos', s.conflicts]);
    covInc.addRow(['Duplicidades evitadas', s.duplicatesAvoided]);
    covInc.addRow([]);
    for (const a of payload.incomeCoverage.assets) {
      covInc.addRow([
        sanitizeCell(a.ticker),
        sanitizeCell(a.appliedClass),
        a.hasCanonicalPaid ? 'sim' : 'não',
        a.hasProviderCoverage ? 'sim' : 'não',
        a.hasFutureCoverage ? 'sim' : 'não',
        sanitizeCell(a.coverageStatus),
        a.futureEventCount,
        a.pastDueEventCount,
        a.conflictCount,
        sanitizeCell(a.lastCanonicalPaymentDate ?? ''),
        sanitizeCell(a.gapReasons.join(', ')),
      ]);
    }
  }

  if (payload.projection) {
    const proj = wb.addWorksheet('Projeções');
    proj.columns = [
      { header: 'Projeção é estimativa — não é anúncio nem pagamento confirmado.', width: 70 },
      { header: '', width: 20 },
      { header: '', width: 20 },
      { header: '', width: 20 },
      { header: '', width: 20 },
      { header: '', width: 20 },
    ];
    proj.getRow(1).font = bold.font;
    const ps = payload.projection.summary;
    proj.addRow(['Referência', payload.projection.referenceDate]);
    proj.addRow(['Horizonte (meses)', payload.projection.horizonMonths]);
    proj.addRow(['Moeda', payload.projection.currency]);
    proj.addRow(['Realizado últimos 12m', dec(ps.realizedLast12Months)]);
    proj.addRow(['Anunciado conhecido', dec(ps.announcedKnownTotal)]);
    proj.addRow(['Projetado conservador', dec(ps.projectedTotals.conservative)]);
    proj.addRow(['Projetado base', dec(ps.projectedTotals.base)]);
    proj.addRow(['Projetado superior', dec(ps.projectedTotals.upper)]);
    proj.addRow(['Ativos projetáveis', `${ps.projectedAssets}/${ps.eligibleAssets}`]);
    proj.addRow(['Ativos insuficientes', ps.insufficientAssets]);
    proj.addRow([]);
    proj.addRow(['Ativo', 'Classe aplicada', 'Método', 'Qualidade', 'Anunciado conhecido', 'Proj. conservador', 'Proj. base', 'Proj. superior', 'Limitações']).font = bold.font;
    for (const a of payload.projection.assets) {
      proj.addRow([
        sanitizeCell(a.ticker),
        sanitizeCell(a.appliedClass),
        sanitizeCell(a.method),
        sanitizeCell(a.quality),
        dec(a.announcedKnownTotal),
        dec(a.projectedByScenario.conservative),
        dec(a.projectedByScenario.base),
        dec(a.projectedByScenario.upper),
        sanitizeCell(a.limitations.join(', ')),
      ]);
    }
  }

  if (payload.simulation) {
    const sim = wb.addWorksheet('Simulação');
    sim.columns = [
      { header: 'Valores hipotéticos — não representam operações reais', width: 70 },
      { header: '', width: 20 },
      { header: '', width: 20 },
      { header: '', width: 20 },
      { header: '', width: 20 },
      { header: '', width: 20 },
    ];
    sim.getRow(1).font = bold.font;
    const sa = payload.simulation.assumptions;
    sim.addRow(['Referência', sa.referenceDate]);
    sim.addRow(['Moeda', sa.currency]);
    sim.addRow(['Horizonte (meses)', sa.horizonMonths]);
    sim.addRow(['Cenário APP-26I', sa.scenario]);
    sim.addRow(['Taxa de reinvestimento %', sa.reinvestmentRatePercent]);
    sim.addRow(['Estratégia', sa.strategy]);
    sim.addRow(['Granularidade', sa.granularity]);
    sim.addRow(['Política de preços', sa.pricePolicy]);
    sim.addRow(['Fingerprint', payload.simulation.inputFingerprint]);
    sim.addRow(['Patrimônio inicial simulado', dec(payload.simulation.totals.initialInvestedValue)]);
    sim.addRow(['Patrimônio virtual final', dec(payload.simulation.totals.finalVirtualWealth)]);
    sim.addRow(['Renda acumulada simulada', dec(payload.simulation.totals.cumulativeIncome)]);
    sim.addRow(['Reinvestido acumulado', dec(payload.simulation.totals.cumulativeReinvested)]);
    sim.addRow(['Retirado acumulado', dec(payload.simulation.totals.cumulativeWithdrawn)]);
    sim.addRow(['Caixa residual final', dec(payload.simulation.totals.finalCash)]);
    sim.addRow([]);
    sim.addRow(['Mês', 'Renda simulada', 'Reinvestida', 'Retirada', 'Aporte', 'Caixa final', 'Patrimônio virtual']).font = bold.font;
    for (const m of payload.simulation.months) {
      sim.addRow([sanitizeCell(m.period), dec(m.income), dec(m.reinvested), dec(m.withdrawn), dec(m.contribution), dec(m.closingCash), dec(m.virtualWealth)]);
    }
    sim.addRow([]);
    sim.addRow(['Ativo', 'Classe', 'Qtd. inicial', 'Qtd. virtual final', 'Adicionadas', 'Renda simulada', 'Patrimônio virtual']).font = bold.font;
    for (const a of payload.simulation.assets) {
      sim.addRow([sanitizeCell(a.ticker), sanitizeCell(a.appliedClass), dec(a.initialQuantity), dec(a.finalQuantity), dec(a.unitsAdded), dec(a.totalIncomeSimulated), dec(a.finalMarketValue)]);
    }
  }

  if (payload.goal) {
    const g = wb.addWorksheet('Metas');
    g.columns = [
      { header: 'SIMULAÇÃO HIPOTÉTICA — NÃO REPRESENTA GARANTIA DE RESULTADO', width: 72 },
      { header: '', width: 20 },
      { header: '', width: 20 },
      { header: '', width: 20 },
      { header: '', width: 20 },
      { header: '', width: 20 },
    ];
    g.getRow(1).font = bold.font;
    g.addRow(['Tipo de meta', payload.goal.goalType]);
    g.addRow(['Meta', dec(payload.goal.targetAmount)]);
    g.addRow(['Moeda', payload.goal.currency]);
    g.addRow(['Referência', payload.goal.referenceDate]);
    g.addRow(['Horizonte (meses)', payload.goal.horizonMonths]);
    g.addRow(['Regra de sustentabilidade', payload.goal.sustainabilityRule]);
    g.addRow(['Status', payload.goal.status]);
    g.addRow(['First crossing', payload.goal.firstCrossingPeriod ?? '']);
    g.addRow(['Sustentável', payload.goal.sustainablePeriod ?? '']);
    g.addRow(['Gap ao final', dec(payload.goal.gapAtEnd)]);
    g.addRow(['Métrica final', dec(payload.goal.finalMetric)]);
    g.addRow(['Fingerprint', payload.goal.fingerprint]);
    g.addRow([]);
    g.addRow(['Mês', 'Renda simulada', 'Média 12m', 'Patrimônio virtual', 'Cruzou', 'Sustentável']).font = bold.font;
    for (const m of payload.goal.months) {
      g.addRow([sanitizeCell(m.period), dec(m.income), dec(m.trailing12Average), dec(m.virtualWealth), m.firstCrossing ? 'sim' : '', m.sustainable ? 'sim' : '']);
    }
  }

  qual.addRow([]);
  qual.addRow(['Indicador de retorno', 'Valor %', 'Situação', 'Motivo']);
  for (const r of payload.returns) {
    qual.addRow([sanitizeCell(r.key), dec(r.valuePercent), sanitizeCell(r.status), sanitizeCell(r.reason ?? '')]);
  }

  const buffer = await wb.xlsx.writeBuffer();
  return Buffer.from(buffer as ArrayBuffer);
}
