/* eslint-disable no-console */
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { PrismaClient } from '@prisma/client';
import { Quantity } from '@atlas/domain';
import { TransactionMapper } from '@atlas/database';
import { replayPortfolio } from '@atlas/portfolio-engine';

export const SCORING_WEIGHTS = Object.freeze({
  authorityAndCorrectness: 0.25,
  futureConfirmedEvents: 0.2,
  brazilCoverage: 0.15,
  eventFieldsCompleteness: 0.1,
  correctionsAndCancellations: 0.1,
  licensing: 0.1,
  cost: 0.05,
  rateLimitsAndReliability: 0.05,
});

export type LicensingStatus = 'ALLOWED_BY_PUBLISHED_TERMS' | 'UNCLEAR' | 'CONTACT_REQUIRED';
export type RiskLevel = 'LOW' | 'MEDIUM' | 'HIGH';

export interface ProviderCandidateSpec {
  readonly id: string;
  readonly name: string;
  readonly officialUrl: string;
  readonly sourceClass: string;
  readonly authorityTier: number;
  readonly estimatesOnly: boolean;
  readonly brazilB3Coverage: boolean;
  readonly dividendSupport: boolean;
  readonly jcpSupport: boolean;
  readonly fiiSupport: boolean;
  readonly futureConfirmedEvents: boolean;
  readonly hasRecordDate: boolean;
  readonly hasExDate: boolean;
  readonly hasPaymentDate: boolean;
  readonly supportsUnknownPaymentDate: boolean;
  readonly hasAmountPerUnit: boolean;
  readonly hasStableEventId: boolean;
  readonly correctionsSupport: 'EXPLICIT' | 'POLLING_DIFF' | 'NONE';
  readonly historicalDepth: string;
  readonly authentication: string;
  readonly freeTier: string;
  readonly paidPricing: string;
  readonly rateLimits: string;
  readonly licensingStatus: LicensingStatus;
  readonly localPersistenceAllowed: boolean;
  readonly slaInfo: string;
  readonly documentationQuality: 'HIGH' | 'MEDIUM' | 'LOW';
  readonly deliveryMode: 'POLLING' | 'WEBHOOK_AND_POLLING' | 'BULK_FILE';
  readonly termsRestrictions: string;
  readonly confidenceLevel: 'HIGH' | 'MEDIUM' | 'LOW';
  readonly risks: {
    readonly dataQuality: RiskLevel;
    readonly operational: RiskLevel;
    readonly licensing: RiskLevel;
    readonly implementationComplexity: RiskLevel;
    readonly vendorLockIn: RiskLevel;
  };
  readonly rawScores0To100: {
    readonly authorityAndCorrectness: number;
    readonly futureConfirmedEvents: number;
    readonly brazilCoverage: number;
    readonly eventFieldsCompleteness: number;
    readonly correctionsAndCancellations: number;
    readonly licensing: number;
    readonly cost: number;
    readonly rateLimitsAndReliability: number;
  };
}

export interface ScoredProviderCandidate {
  readonly id: string;
  readonly name: string;
  readonly weightedScore: number;
  readonly hardGatePassed: boolean;
  readonly hardGateFailures: readonly string[];
  readonly warnings: readonly string[];
}

export function scoreProviderCandidate(c: ProviderCandidateSpec): ScoredProviderCandidate {
  const hardGateFailures: string[] = [];
  const warnings: string[] = [];

  if (c.estimatesOnly) {
    hardGateFailures.push('HARD_GATE_FAIL: ESTIMATES_ONLY_NOT_CONFIRMED');
  }
  if (!c.brazilB3Coverage) {
    hardGateFailures.push('HARD_GATE_FAIL: NO_RELEVANT_B3_COVERAGE');
  }
  if (!c.futureConfirmedEvents) {
    hardGateFailures.push('HARD_GATE_FAIL: NO_FUTURE_CONFIRMED_EVENTS');
  }
  if (!c.hasRecordDate) {
    hardGateFailures.push('HARD_GATE_FAIL: MISSING_RECORD_DATE_FOR_ENTITLEMENT');
  }
  if (!c.localPersistenceAllowed || c.licensingStatus === 'CONTACT_REQUIRED') {
    hardGateFailures.push(`HARD_GATE_FAIL: LICENSING_${c.licensingStatus}`);
  }
  if (c.correctionsSupport === 'NONE') {
    warnings.push('NO_CORRECTION_SEMANTICS');
  } else if (c.correctionsSupport === 'POLLING_DIFF') {
    warnings.push('CORRECTIONS_DETECTED_VIA_POLLING_DIFF_ONLY');
  }
  if (!c.hasStableEventId) {
    warnings.push('NO_NATIVE_EVENT_ID_ATLAS_CROSS_SOURCE_IDENTITY_REQUIRED');
  }

  const s = c.rawScores0To100;
  const weighted =
    s.authorityAndCorrectness * SCORING_WEIGHTS.authorityAndCorrectness +
    s.futureConfirmedEvents * SCORING_WEIGHTS.futureConfirmedEvents +
    s.brazilCoverage * SCORING_WEIGHTS.brazilCoverage +
    s.eventFieldsCompleteness * SCORING_WEIGHTS.eventFieldsCompleteness +
    s.correctionsAndCancellations * SCORING_WEIGHTS.correctionsAndCancellations +
    s.licensing * SCORING_WEIGHTS.licensing +
    s.cost * SCORING_WEIGHTS.cost +
    s.rateLimitsAndReliability * SCORING_WEIGHTS.rateLimitsAndReliability;

  return Object.freeze({
    id: c.id,
    name: c.name,
    weightedScore: Math.round(weighted * 100) / 100,
    hardGatePassed: hardGateFailures.length === 0,
    hardGateFailures: Object.freeze(hardGateFailures),
    warnings: Object.freeze(warnings),
  });
}

export const RESEARCHED_CANDIDATES: readonly ProviderCandidateSpec[] = Object.freeze([
  {
    id: 'brapi-dev',
    name: 'brapi.dev (v2 Stocks + FII Dividends)',
    officialUrl: 'https://brapi.dev/docs',
    sourceClass: 'COMMERCIAL_MARKET_DATA',
    authorityTier: 50,
    estimatesOnly: false,
    brazilB3Coverage: true,
    dividendSupport: true,
    jcpSupport: true,
    fiiSupport: true,
    futureConfirmedEvents: true,
    hasRecordDate: true, // lastDatePrior (Data COM)
    hasExDate: false, // derivable from lastDatePrior + B3 trading day
    hasPaymentDate: true,
    supportsUnknownPaymentDate: true,
    hasAmountPerUnit: true, // rate + rawRate (includeRaw=true)
    hasStableEventId: false,
    correctionsSupport: 'POLLING_DIFF',
    historicalDepth: '10+ years (Pro plan)',
    authentication: 'Bearer API token (Authorization: Bearer <token>)',
    freeTier: 'Free (R$ 0) — demo tickers only, no full dividends access',
    paidPricing: 'Startup ~R$ 119,99/mo (stocks); Pro ~R$ 139,99/mo (stocks + FIIs + includeRaw); Business ~R$ 1.399,99/mo',
    rateLimits: '150,000 req/mo (Startup) / 500,000 req/mo (Pro), up to 20 tickers/call',
    licensingStatus: 'ALLOWED_BY_PUBLISHED_TERMS',
    localPersistenceAllowed: true,
    slaInfo: 'NOT_PUBLICLY_DOCUMENTED (commercial SaaS uptime)',
    documentationQuality: 'HIGH',
    deliveryMode: 'POLLING',
    termsRestrictions: 'Aggregated from B3/CVM public sources; local caching explicitly recommended; no warranty on future payout changes',
    confidenceLevel: 'HIGH',
    risks: {
      dataQuality: 'MEDIUM',
      operational: 'LOW',
      licensing: 'LOW',
      implementationComplexity: 'LOW',
      vendorLockIn: 'LOW',
    },
    rawScores0To100: {
      authorityAndCorrectness: 72,
      futureConfirmedEvents: 90,
      brazilCoverage: 95,
      eventFieldsCompleteness: 88,
      correctionsAndCancellations: 65,
      licensing: 90,
      cost: 80,
      rateLimitsAndReliability: 85,
    },
  },
  {
    id: 'b3-official-api',
    name: 'B3 Official APIs (developers.b3.com.br / Área do Investidor)',
    officialUrl: 'https://developers.b3.com.br',
    sourceClass: 'OFFICIAL_B3_PRIMARY',
    authorityTier: 100,
    estimatesOnly: false,
    brazilB3Coverage: true,
    dividendSupport: true,
    jcpSupport: true,
    fiiSupport: true,
    futureConfirmedEvents: true,
    hasRecordDate: true,
    hasExDate: true,
    hasPaymentDate: true,
    supportsUnknownPaymentDate: true,
    hasAmountPerUnit: true,
    hasStableEventId: true,
    correctionsSupport: 'EXPLICIT',
    historicalDepth: 'Full B3 clearing history',
    authentication: 'Institutional mTLS/OAuth2 + explicit CPF investor consent + compliance onboarding',
    freeTier: 'None (no public self-service or free tier)',
    paidPricing: 'CONTACT_REQUIRED (commercial B3 Market Data / Investor API license)',
    rateLimits: 'NOT_PUBLICLY_DOCUMENTED (contractual)',
    licensingStatus: 'CONTACT_REQUIRED',
    localPersistenceAllowed: false, // Requires signed institutional contract
    slaInfo: 'Enterprise contractual SLA',
    documentationQuality: 'MEDIUM',
    deliveryMode: 'POLLING',
    termsRestrictions: 'Strict B3 IP & Market Data licensing; portal scraping prohibited',
    confidenceLevel: 'HIGH',
    risks: {
      dataQuality: 'LOW',
      operational: 'MEDIUM',
      licensing: 'HIGH',
      implementationComplexity: 'HIGH',
      vendorLockIn: 'MEDIUM',
    },
    rawScores0To100: {
      authorityAndCorrectness: 100,
      futureConfirmedEvents: 100,
      brazilCoverage: 100,
      eventFieldsCompleteness: 100,
      correctionsAndCancellations: 95,
      licensing: 20,
      cost: 10,
      rateLimitsAndReliability: 90,
    },
  },
  {
    id: 'cvm-dados-abertos',
    name: 'CVM Dados Abertos (dados.cvm.gov.br CKAN)',
    officialUrl: 'https://dados.cvm.gov.br',
    sourceClass: 'OFFICIAL_ISSUER_CVM',
    authorityTier: 90,
    estimatesOnly: false,
    brazilB3Coverage: true,
    dividendSupport: false, // Periodic unstructured notices for stocks
    jcpSupport: false,
    fiiSupport: true, // fii-doc-inf_mensal ZIP/CSV
    futureConfirmedEvents: false, // Periodic post-factum monthly filings
    hasRecordDate: false,
    hasExDate: false,
    hasPaymentDate: false,
    supportsUnknownPaymentDate: false,
    hasAmountPerUnit: true,
    hasStableEventId: false,
    correctionsSupport: 'POLLING_DIFF',
    historicalDepth: 'Multi-year official ZIP/CSV archives',
    authentication: 'Public (no auth required)',
    freeTier: '100% Free public government open data',
    paidPricing: 'R$ 0 (Public)',
    rateLimits: 'NOT_PUBLICLY_DOCUMENTED (polite bulk download)',
    licensingStatus: 'ALLOWED_BY_PUBLISHED_TERMS',
    localPersistenceAllowed: true,
    slaInfo: 'Best-effort public government portal',
    documentationQuality: 'MEDIUM',
    deliveryMode: 'BULK_FILE',
    termsRestrictions: 'Brazilian Open Government Data; requires heavy custom ZIP/CSV parsing',
    confidenceLevel: 'HIGH',
    risks: {
      dataQuality: 'MEDIUM',
      operational: 'MEDIUM',
      licensing: 'LOW',
      implementationComplexity: 'HIGH',
      vendorLockIn: 'LOW',
    },
    rawScores0To100: {
      authorityAndCorrectness: 92,
      futureConfirmedEvents: 15,
      brazilCoverage: 50,
      eventFieldsCompleteness: 30,
      correctionsAndCancellations: 40,
      licensing: 100,
      cost: 100,
      rateLimitsAndReliability: 70,
    },
  },
  {
    id: 'eodhd',
    name: 'EODHD (EOD Historical Data — /api/div/*.SA)',
    officialUrl: 'https://eodhd.com/financial-apis/api-splits-dividends',
    sourceClass: 'COMMERCIAL_MARKET_DATA',
    authorityTier: 50,
    estimatesOnly: false,
    brazilB3Coverage: true,
    dividendSupport: true,
    jcpSupport: false, // Does not distinguish JCP vs Dividendo natively
    fiiSupport: false, // Spotty FII coverage vs B3-native
    futureConfirmedEvents: true,
    hasRecordDate: true, // Generally available for major .SA stocks
    hasExDate: true,
    hasPaymentDate: false, // Official docs warn paymentDate frequently null for B3
    supportsUnknownPaymentDate: true,
    hasAmountPerUnit: true,
    hasStableEventId: false,
    correctionsSupport: 'POLLING_DIFF',
    historicalDepth: '30+ years global EOD',
    authentication: 'API token query param (?api_token=...)',
    freeTier: 'Demo token (AAPL.US only; B3 requires account)',
    paidPricing: 'USD 29.99/mo or USD 299.90/yr (All-World Extended Personal Use)',
    rateLimits: '100,000 API calls/day, 1,000 req/min',
    licensingStatus: 'ALLOWED_BY_PUBLISHED_TERMS',
    localPersistenceAllowed: true,
    slaInfo: 'Commercial SaaS; personal use license prohibits redistribution',
    documentationQuality: 'HIGH',
    deliveryMode: 'POLLING',
    termsRestrictions: 'Personal/internal use only; no redistribution or commercial resale',
    confidenceLevel: 'HIGH',
    risks: {
      dataQuality: 'HIGH',
      operational: 'LOW',
      licensing: 'LOW',
      implementationComplexity: 'LOW',
      vendorLockIn: 'LOW',
    },
    rawScores0To100: {
      authorityAndCorrectness: 55,
      futureConfirmedEvents: 60,
      brazilCoverage: 60,
      eventFieldsCompleteness: 55,
      correctionsAndCancellations: 50,
      licensing: 85,
      cost: 70,
      rateLimitsAndReliability: 90,
    },
  },
  {
    id: 'fmp-twelvedata',
    name: 'Financial Modeling Prep (FMP) / Twelve Data (.SA / BVMF)',
    officialUrl: 'https://site.financialmodelingprep.com/developer/docs',
    sourceClass: 'COMMERCIAL_MARKET_DATA',
    authorityTier: 50,
    estimatesOnly: false,
    brazilB3Coverage: true,
    dividendSupport: true,
    jcpSupport: false, // No native JCP vs Dividend classification
    fiiSupport: false, // Limited FII coverage
    futureConfirmedEvents: true,
    hasRecordDate: true,
    hasExDate: true,
    hasPaymentDate: true,
    supportsUnknownPaymentDate: false,
    hasAmountPerUnit: true,
    hasStableEventId: false,
    correctionsSupport: 'POLLING_DIFF',
    historicalDepth: '10+ years',
    authentication: 'API key',
    freeTier: '250 req/day (FMP) / 800 credits/day (Twelve Data), US-focused',
    paidPricing: 'Paid subscription required for full B3 international coverage (USD)',
    rateLimits: 'Plan-dependent (daily/minute caps)',
    licensingStatus: 'ALLOWED_BY_PUBLISHED_TERMS',
    localPersistenceAllowed: true,
    slaInfo: 'Commercial SaaS',
    documentationQuality: 'HIGH',
    deliveryMode: 'POLLING',
    termsRestrictions: 'No redistribution on personal/starter tiers',
    confidenceLevel: 'MEDIUM',
    risks: {
      dataQuality: 'HIGH',
      operational: 'LOW',
      licensing: 'LOW',
      implementationComplexity: 'LOW',
      vendorLockIn: 'LOW',
    },
    rawScores0To100: {
      authorityAndCorrectness: 55,
      futureConfirmedEvents: 65,
      brazilCoverage: 55,
      eventFieldsCompleteness: 60,
      correctionsAndCancellations: 50,
      licensing: 80,
      cost: 65,
      rateLimitsAndReliability: 80,
    },
  },
  {
    id: 'pluggy-open-finance',
    name: 'Pluggy / Open Finance Brasil (Fase 4B Investimentos)',
    officialUrl: 'https://docs.pluggy.ai',
    sourceClass: 'OFFICIAL_BROKER_ACCOUNT',
    authorityTier: 80,
    estimatesOnly: false,
    brazilB3Coverage: true,
    dividendSupport: true,
    jcpSupport: true,
    fiiSupport: true,
    futureConfirmedEvents: false, // Primarily custody positions & settled transactions (INTEREST)
    hasRecordDate: false, // Account transactions lack universal Data COM
    hasExDate: false,
    hasPaymentDate: true,
    supportsUnknownPaymentDate: false,
    hasAmountPerUnit: false,
    hasStableEventId: true,
    correctionsSupport: 'POLLING_DIFF',
    historicalDepth: 'Brokerage account history window',
    authentication: 'OAuth2 + explicit user consent via Banco Central ITP flow',
    freeTier: 'Sandbox only',
    paidPricing: 'CONTACT_REQUIRED (B2B SaaS / per-connection pricing)',
    rateLimits: 'NOT_PUBLICLY_DOCUMENTED (plan-based)',
    licensingStatus: 'CONTACT_REQUIRED',
    localPersistenceAllowed: true,
    slaInfo: 'Regulated ITP (Banco Central do Brasil)',
    documentationQuality: 'HIGH',
    deliveryMode: 'WEBHOOK_AND_POLLING',
    termsRestrictions: 'Requires B2B contract & LGPD/Open Finance consent management; brokerage-specific',
    confidenceLevel: 'HIGH',
    risks: {
      dataQuality: 'LOW',
      operational: 'MEDIUM',
      licensing: 'MEDIUM',
      implementationComplexity: 'HIGH',
      vendorLockIn: 'MEDIUM',
    },
    rawScores0To100: {
      authorityAndCorrectness: 85,
      futureConfirmedEvents: 25,
      brazilCoverage: 85,
      eventFieldsCompleteness: 45,
      correctionsAndCancellations: 60,
      licensing: 55,
      cost: 30,
      rateLimitsAndReliability: 80,
    },
  },
]);

const PORTFOLIO_ID = '00000000-0000-4000-8000-000000000002';
const CLOSED_ASSETS: Readonly<Record<string, string>> = {
  IRBR3: '29',
  SNAG11: '1846',
  WIZC3: '1200',
  SNID11: '310',
  EGIE3: '280',
  COGN3: '330',
  FLRY3: '315',
  EZTC3: '1471',
  SOJA3: '943',
  ITSA4: '1000.54',
  JHSF3: '400',
  SAPR4: '2500',
};

function getOwnerUrl(): string {
  const line = readFileSync('.env', 'utf8').match(/^DATABASE_URL=(.+)$/m)?.[1] ?? '';
  return line.trim().replace(/^["']|["']$/g, '').replace('/atlas_dev', '/atlas_local');
}

async function captureOwnerDb(prisma: PrismaClient) {
  const [srv] = await prisma.$queryRaw<Array<{ version: string; data_directory: string }>>`
    SELECT version(), current_setting('data_directory') AS data_directory
  `;
  const [mig] = await prisma.$queryRaw<Array<{ count: bigint }>>`
    SELECT COUNT(*)::bigint AS count FROM _prisma_migrations WHERE finished_at IS NOT NULL
  `;
  const txCount = await prisma.transaction.count();
  const revCount = await prisma.incomeEventRevisionRecord.count();
  const allTxs = await prisma.transaction.findMany({
    where: { portfolioId: PORTFOLIO_ID },
    orderBy: [{ id: 'asc' }],
  });
  const txHash = createHash('sha256')
    .update(
      allTxs
        .map((t) =>
          [
            t.id,
            t.type,
            t.assetId,
            t.accountId,
            t.tradeDate.toISOString().slice(0, 10),
            t.quantity?.toString() ?? '',
            t.unitPrice?.toString() ?? '',
            (t as any).grossAmount?.toString() ?? '',
            (t as any).netAmount?.toString() ?? '',
            t.currency,
          ].join('|'),
        )
        .join('\n'),
    )
    .digest('hex');

  const assets = await prisma.asset.findMany({ select: { id: true, ticker: true } });
  const assetIdByTicker = new Map(assets.map((a) => [a.ticker, a.id]));
  const replayed = replayPortfolio({
    portfolioId: PORTFOLIO_ID,
    transactions: allTxs.map((r) => TransactionMapper.toDomain(r)),
  });
  const closedAssetsSmoke = Object.entries(CLOSED_ASSETS).map(([ticker, expected]) => {
    const id = assetIdByTicker.get(ticker);
    const observed = id ? (replayed.state.assets.get(id as any)?.quantity.toString() ?? '0') : '0';
    return { ticker, expected, observed, match: Quantity.from(expected).equals(Quantity.from(observed)) };
  });
  const fesa4Id = assetIdByTicker.get('FESA4');
  const fesa4Qty = fesa4Id ? (replayed.state.assets.get(fesa4Id as any)?.quantity.toString() ?? '0') : '0';

  return {
    capturedAt: new Date().toISOString(),
    clusterVersion: srv?.version ?? 'UNKNOWN',
    dataDirectory: srv?.data_directory ?? 'UNKNOWN',
    transactions: txCount,
    migrations: Number(mig?.count ?? 0),
    incomeEventRevisions: revCount,
    canonicalTransactionSetHash: txHash,
    fesa4QuantityWithoutSplit: fesa4Qty,
    closedAssetsSmoke,
    allClosedMatch: closedAssetsSmoke.every((c) => c.match),
  };
}

async function runCli() {
  const prisma = new PrismaClient({ datasources: { db: { url: getOwnerUrl() } } });
  const accessedAt = '2026-12-15';
  const nowIso = new Date().toISOString();
  const logs: string[] = [];
  const log = (m: string) => {
    const line = `[${new Date().toISOString()}] ${m}`;
    logs.push(line);
    console.log(line);
  };

  try {
    const pre = await captureOwnerDb(prisma);
    const scored = RESEARCHED_CANDIDATES.map(scoreProviderCandidate).sort(
      (a, b) => Number(b.hardGatePassed) - Number(a.hardGatePassed) || b.weightedScore - a.weightedScore,
    );
    const post = await captureOwnerDb(prisma);

    const artifacts: Record<string, unknown> = {
      'hv-logs/app-26d-r0-research-sources.json': {
        schemaVersion: 'app-26d-r0.research-sources.v1',
        accessedAt,
        generatedAt: nowIso,
        authenticatedProviderCalls: 0,
        sources: [
          { title: 'brapi.dev — Stock & FII Dividends v2 Docs & Pricing', url: 'https://brapi.dev/docs', accessedAt, fact: '/api/v2/stocks/dividends and /api/v2/fii/dividends expose label (DIVIDENDO/JCP/RENDIMENTO), lastDatePrior (Data COM), paymentDate (including future announced when endDate omitted), approvedOn, rate & rawRate (includeRaw=true). Pro plan ~R$ 139,99/mo (500k req/mo) unlocks FIIs + stocks; local caching recommended.' },
          { title: 'B3 for Developers & Área do Investidor APIs', url: 'https://developers.b3.com.br', accessedAt, fact: 'Institutional focus with no public free self-service tier; APIs da Área do Investidor (including Eventos Provisionados) require corporate compliance onboarding, commercial contract, and explicit CPF consent.' },
          { title: 'CVM Dados Abertos (CKAN Portal)', url: 'https://dados.cvm.gov.br', accessedAt, fact: 'Free public CKAN API serving ZIP/CSV periodic filings (fii-doc-inf_mensal, DFIN); does not expose a structured real-time future confirmed proventos feed for stocks+FIIs.' },
          { title: 'EODHD Splits & Dividends API + All-World Extended Pricing', url: 'https://eodhd.com/financial-apis/api-splits-dividends', accessedAt, fact: 'USD 29.99/mo (100k calls/day, 1k/min, personal use license permits local caching). Official docs warn declarationDate and paymentDate are frequently null for B3 (.SA) tickers, and no native JCP/FII separation.' },
          { title: 'Financial Modeling Prep & Twelve Data Dividends Docs', url: 'https://site.financialmodelingprep.com/developer/docs', accessedAt, fact: 'Global dividend endpoints support .SA/BVMF symbols on paid tiers, but lack native Brazilian JCP vs Dividendo vs FII_INCOME classification.' },
          { title: 'Pluggy & Open Finance Brasil Investments API', url: 'https://docs.pluggy.ai', accessedAt, fact: 'Regulated Banco Central ITP with explicit OAuth user consent; brokerage-specific custody & settled transaction feed (INTEREST), not a universal corporate-event feed with Data COM.' },
        ],
      },
      'hv-logs/app-26d-r0-provider-matrix.json': {
        schemaVersion: 'app-26d-r0.provider-matrix.v1',
        accessedAt,
        generatedAt: nowIso,
        candidatesCount: RESEARCHED_CANDIDATES.length,
        candidates: RESEARCHED_CANDIDATES,
      },
      'hv-logs/app-26d-r0-provider-scoring.json': {
        schemaVersion: 'app-26d-r0.provider-scoring.v1',
        accessedAt,
        generatedAt: nowIso,
        weights: SCORING_WEIGHTS,
        rankedCandidates: scored,
      },
      'hv-logs/app-26d-r0-provider-licensing.json': {
        schemaVersion: 'app-26d-r0.provider-licensing.v1',
        accessedAt,
        generatedAt: nowIso,
        summary: RESEARCHED_CANDIDATES.map((c) => ({
          id: c.id,
          name: c.name,
          licensingStatus: c.licensingStatus,
          localPersistenceAllowed: c.localPersistenceAllowed,
          redistributionNeededByAtlas: false,
          termsRestrictions: c.termsRestrictions,
        })),
      },
      'hv-logs/app-26d-r0-provider-api-capabilities.json': {
        schemaVersion: 'app-26d-r0.api-capabilities.v1',
        accessedAt,
        generatedAt: nowIso,
        primarySelectedCapabilities: {
          provider: 'brapi.dev',
          endpoints: [
            'GET https://brapi.dev/api/v2/stocks/dividends?symbols=PETR4,ITSA4&includeRaw=true',
            'GET https://brapi.dev/api/v2/fii/dividends?symbols=MXRF11,SNAG11&includeRaw=true',
          ],
          fieldMapping: {
            ticker: 'symbol / assetIssued',
            incomeType: 'label (DIVIDENDO -> DIVIDEND, JCP -> JCP, RENDIMENTO -> FII_INCOME)',
            declaredDate: 'approvedOn',
            recordDate: 'lastDatePrior (Data COM)',
            paymentDate: 'paymentDate (nullable / future when endDate omitted)',
            amountPerUnit: 'rawRate (unadjusted preferred) / rate',
          },
          rawPayloadPolicy: 'Persist normalized observation fields + SHA-256 rawPayloadHash; do not redistribute raw vendor payloads.',
        },
      },
      'hv-logs/app-26d-r0-provider-shortlist.json': {
        schemaVersion: 'app-26d-r0.shortlist.v1',
        accessedAt,
        generatedAt: nowIso,
        shortlist: [
          { rank: 1, id: 'brapi-dev', role: 'Primary automated universal corporate-event feed (Stocks + JCP + FIIs + Data COM + future confirmed)', score: scored.find((s) => s.id === 'brapi-dev')?.weightedScore },
          { rank: 2, id: 'b3-official-files', role: 'Authoritative reconciliation & zero-cost fallback (existing APP-26B-R1 B3 XLSX + XP PDF importer, tier 100/80)', score: null },
          { rank: 3, id: 'eodhd', role: 'Secondary global fallback for major equities only (limited by null paymentDate & missing JCP/FII typing on B3)', score: scored.find((s) => s.id === 'eodhd')?.weightedScore },
        ],
      },
      'hv-logs/app-26d-r0-provider-selection-decision.json': {
        schemaVersion: 'app-26d-r0.selection-decision.v1',
        accessedAt,
        generatedAt: nowIso,
        decisionType: 'HYBRID_SOURCE_STRATEGY_SELECTED',
        primaryAutomatedProvider: 'brapi.dev (Pro Plan: /api/v2/stocks/dividends + /api/v2/fii/dividends)',
        authoritativeReconciliationAndFallback: 'Official B3 Movimentação / Proventos a Receber files (tier 100) + Official XP Consolidated Position (tier 80) + CVM Dados Abertos FII audit (tier 90)',
        entitlementAuthority: 'Atlas PortfolioReplayEngine (resolveHistoricalEligibleQuantity at Data COM / lastDatePrior)',
        recommendedSyncCadence: '1x daily after B3 close + manual on-demand refresh (< 1,500 req/mo for 50 tickers)',
        migration65Recommended: true,
        r1InitialMode: 'DRY_RUN_ONLY',
      },
      'hv-logs/app-26d-r0-provider-r1-implementation-plan.json': {
        schemaVersion: 'app-26d-r0.r1-plan.v1',
        accessedAt,
        generatedAt: nowIso,
        phase: 'APP-26D-R1 — Confirmed Income Provider Adapter Foundation',
        initialMode: 'DRY_RUN_ONLY (0 automatic canonical writes until HV approves dry-run)',
        deliverables: [
          'Migration #65 (additive): income_event_observations + income_provider_sync_runs',
          'Provider-agnostic IConfirmedIncomeProviderAdapter + BrapiIncomeProviderAdapter (v2 stocks + FIIs)',
          'Cross-source reconciliation service against existing 291 canonical events',
          'Dry-run report & projected receivable delta preview + anomaly spike guard',
          'Zero auto-write until APP-26D-R1-HV01 validates real-world reconciliation',
        ],
      },
      'hv-logs/app-26d-r0-owner-db-integrity.json': {
        schemaVersion: 'app-26d-r0.owner-db-integrity.v1',
        generatedAt: nowIso,
        pre,
        post,
        deltas: {
          transactions: post.transactions - pre.transactions,
          migrations: post.migrations - pre.migrations,
          incomeEventRevisions: post.incomeEventRevisions - pre.incomeEventRevisions,
        },
        transactionHashUnchanged: pre.canonicalTransactionSetHash === post.canonicalTransactionSetHash,
        zeroOwnerDbMutation:
          post.transactions === 193 &&
          post.migrations === 64 &&
          post.incomeEventRevisions === 291 &&
          pre.canonicalTransactionSetHash === post.canonicalTransactionSetHash,
        authenticatedProviderCalls: 0,
      },
    };

    for (const [p, data] of Object.entries(artifacts)) {
      writeFileSync(p, JSON.stringify(data, null, 2), 'utf8');
    }
    log(
      `APP-26D-R0 artifacts written. top=${scored[0]?.id}(${scored[0]?.weightedScore}, pass=${scored[0]?.hardGatePassed}) tx=${post.transactions} rev=${post.incomeEventRevisions}`,
    );
    writeFileSync('hv-logs/app-26d-r0-provider-external-research.log', logs.join('\n') + '\n', 'utf8');
  } finally {
    await prisma.$disconnect();
  }
}

if (process.argv[1]?.endsWith('app-26d-r0-score-and-generate-artifacts.ts')) {
  runCli().catch((err) => {
    console.error('APP-26D-R0 artifact generation failed:', err);
    process.exit(1);
  });
}
