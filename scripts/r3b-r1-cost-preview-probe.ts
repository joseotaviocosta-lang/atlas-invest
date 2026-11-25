/* eslint-disable no-console */
/** APP-23D-R3B-R1 — read-only transfer cost preview endpoint probe. */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const API_BASE = 'http://127.0.0.1:3001';
const PORTFOLIO_ID = '00000000-0000-4000-8000-000000000002';
const HEADERS = { 'Content-Type': 'application/json', 'x-atlas-client': 'desktop-local' };
const GAPS = [
  { ticker: 'ITSA4', gapId: 'evg_3e4ae2299545c8e8' },
  { ticker: 'JHSF3', gapId: 'evg_18dd36c3338af58a' },
  { ticker: 'SAPR4', gapId: 'evg_9eaacd8823145051' },
];

async function main(): Promise<void> {
  const results: unknown[] = [];
  for (const gap of GAPS) {
    const started = Date.now();
    const res = await fetch(
      `${API_BASE}/api/v1/portfolios/${PORTFOLIO_ID}/performance/transfer-evidence/${gap.gapId}/preview`,
      { method: 'POST', headers: HEADERS, body: '{}' },
    );
    const text = await res.text();
    const elapsed = Date.now() - started;
    let json: {
      data?: {
        asset: { ticker: string };
        evidence: { strength: string; documentaryStatus: string; coveragePercent: string };
        before: { quantity: string; totalCost: string | null; costConfidence: string };
        projectedAfter: {
          quantity: string;
          totalCost: string | null;
          averageCost: string | null;
          marketValue: { amount: string } | null;
          unrealizedGainLoss: { amount: string } | null;
          costConfidence: string;
        };
        costProjection: {
          declaredHistoricalCost: string;
          projectedRemainingCost: string | null;
          projectedCostConsumedBySales: string;
          quantityInvariant: boolean;
          marketValueInvariant: boolean;
        };
        realizedImpact: {
          hasPriorSales: boolean;
          sales: Array<{
            after: { costBasisRemoved: string | null; realizedGainLoss: string | null };
          }>;
        };
        confidenceImpact: {
          before: { twr: string; costAsset: string };
          projected: { twr: string; costAsset: string };
          remainingGapCount: number;
          resolvedGapIds: string[];
          gapStatusAfter: string;
          presetImpact: Array<{ preset: string; projectedOverall: string }>;
        };
        taxImpact: { badgeKey: string; officialReassessment: boolean };
        persistenceAllowed: boolean;
        previewState: string;
        expectedLedgerFingerprint: string;
        warnings: Array<{ code: string }>;
      };
      message?: string;
      code?: string;
    } = {};
    try {
      json = JSON.parse(text) as typeof json;
    } catch {
      json = { message: text.slice(0, 300) };
    }
    if (res.status !== 200 || !json.data) {
      console.log(
        JSON.stringify({
          ticker: gap.ticker,
          gapId: gap.gapId,
          status: res.status,
          elapsedMs: elapsed,
          body: json,
        }),
      );
      results.push({ ticker: gap.ticker, gapId: gap.gapId, status: res.status, elapsedMs: elapsed, body: json });
      continue;
    }
    const data = json.data;
    const summary = {
      ticker: data.asset.ticker,
      gapId: gap.gapId,
      status: res.status,
      elapsedMs: elapsed,
      strength: data.evidence.strength,
      documentaryStatus: data.evidence.documentaryStatus,
      coveragePercent: data.evidence.coveragePercent,
      declaredCost: data.costProjection.declaredHistoricalCost,
      before: {
        quantity: data.before.quantity,
        totalCost: data.before.totalCost,
        costConfidence: data.before.costConfidence,
      },
      projected: {
        quantity: data.projectedAfter.quantity,
        totalCost: data.projectedAfter.totalCost,
        averageCost: data.projectedAfter.averageCost,
        marketValue: data.projectedAfter.marketValue?.amount ?? null,
        unrealized: data.projectedAfter.unrealizedGainLoss?.amount ?? null,
        costConfidence: data.projectedAfter.costConfidence,
      },
      consumed: data.costProjection.projectedCostConsumedBySales,
      quantityInvariant: data.costProjection.quantityInvariant,
      marketValueInvariant: data.costProjection.marketValueInvariant,
      priorSales: data.realizedImpact.hasPriorSales,
      projectedSale: data.realizedImpact.sales[0]?.after ?? null,
      confidence: {
        beforeTwr: data.confidenceImpact.before.twr,
        projectedTwr: data.confidenceImpact.projected.twr,
        beforeCostAsset: data.confidenceImpact.before.costAsset,
        projectedCostAsset: data.confidenceImpact.projected.costAsset,
        resolvedGapIds: data.confidenceImpact.resolvedGapIds,
        remainingGapCount: data.confidenceImpact.remainingGapCount,
        gapStatusAfter: data.confidenceImpact.gapStatusAfter,
        allPresetsPartial: data.confidenceImpact.presetImpact.every(
          (preset) => preset.projectedOverall === 'PARTIAL',
        ),
      },
      tax: data.taxImpact,
      persistenceAllowed: data.persistenceAllowed,
      previewState: data.previewState,
      fingerprint: data.expectedLedgerFingerprint.slice(0, 16),
      warnings: data.warnings.map((warning) => warning.code),
    };
    results.push(summary);
    console.log(JSON.stringify(summary));
  }

  const randomPortfolio = '11111111-1111-4111-8111-111111111111';
  const notFoundPortfolio = await fetch(
    `${API_BASE}/api/v1/portfolios/${randomPortfolio}/performance/transfer-evidence/${GAPS[0]!.gapId}/preview`,
    { method: 'POST', headers: HEADERS, body: '{}' },
  );
  const randomGap = await fetch(
    `${API_BASE}/api/v1/portfolios/${PORTFOLIO_ID}/performance/transfer-evidence/evg_does_not_exist/preview`,
    { method: 'POST', headers: HEADERS, body: '{}' },
  );
  const unauthorized = await fetch(
    `${API_BASE}/api/v1/portfolios/${PORTFOLIO_ID}/performance/transfer-evidence/${GAPS[0]!.gapId}/preview`,
    { method: 'POST', body: '{}' },
  );
  console.log('not_found_portfolio_status =', notFoundPortfolio.status);
  console.log('not_found_gap_status =', randomGap.status);
  console.log('unauthorized_status =', unauthorized.status);

  const outPath = path.join(os.tmpdir(), 'r3b-r1-cost-preview.json');
  fs.writeFileSync(
    outPath,
    JSON.stringify(
      {
        results,
        notFoundPortfolioStatus: notFoundPortfolio.status,
        notFoundGapStatus: randomGap.status,
        unauthorizedStatus: unauthorized.status,
      },
      null,
      2,
    ),
    'utf8',
  );
  console.log('JSON written to', outPath);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
