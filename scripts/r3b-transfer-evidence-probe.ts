/* eslint-disable no-console */
/** APP-23D-R3B — read-only transfer-evidence endpoint probe. */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const API_BASE = 'http://127.0.0.1:3001';
const PORTFOLIO_ID = '00000000-0000-4000-8000-000000000002';
const HEADERS = { 'Content-Type': 'application/json', 'x-atlas-client': 'desktop-local' };

interface TransferRecord {
  gapId: string;
  traceIds: string[];
  transactionId: string;
  asset: { ticker: string; name: string };
  quantity: string;
  tradeDate: string;
  readiness: string;
  evidence: {
    strength: string;
    coveredQuantity: string;
    coveragePercent: string;
    totalHistoricalCost: string | null;
    unitCosts: string[];
    acquisitionDates: string[];
  };
  evidencePresent: Array<{ labelKey: string }>;
  evidenceMissing: Array<{ labelKey: string }>;
  checklist: Array<{ key: string; status: string }>;
  previewDesign: { writeReady: boolean; blockers: string[] };
}

async function main(): Promise<void> {
  const started = Date.now();
  const res = await fetch(
    `${API_BASE}/api/v1/portfolios/${PORTFOLIO_ID}/performance/transfer-evidence`,
    { headers: HEADERS },
  );
  const text = await res.text();
  const json = JSON.parse(text) as {
    data: {
      portfolioId: string;
      summary: Record<string, number>;
      records: TransferRecord[];
    };
  };
  const elapsed = Date.now() - started;
  console.log('HTTP', res.status, 'elapsed_ms', elapsed);
  console.log('summary =', JSON.stringify(json.data.summary));
  console.log('records =', json.data.records.length);
  for (const record of json.data.records) {
    console.log(
      JSON.stringify({
        ticker: record.asset.ticker,
        gapId: record.gapId,
        traceIds: record.traceIds,
        transactionId: record.transactionId,
        quantity: record.quantity,
        tradeDate: record.tradeDate,
        readiness: record.readiness,
        strength: record.evidence.strength,
        covered: record.evidence.coveredQuantity,
        coveragePercent: record.evidence.coveragePercent,
        totalCost: record.evidence.totalHistoricalCost,
        unitCosts: record.evidence.unitCosts,
        acquisitionDates: record.evidence.acquisitionDates,
        checklist: record.checklist,
        writeReady: record.previewDesign.writeReady,
        blockers: record.previewDesign.blockers,
        present: record.evidencePresent.map((item) => item.labelKey),
        missing: record.evidenceMissing.map((item) => item.labelKey),
      }),
    );
  }

  const random = '11111111-1111-4111-8111-111111111111';
  const notFound = await fetch(
    `${API_BASE}/api/v1/portfolios/${random}/performance/transfer-evidence`,
    { headers: HEADERS },
  );
  const unauthorized = await fetch(
    `${API_BASE}/api/v1/portfolios/${PORTFOLIO_ID}/performance/transfer-evidence`,
  );
  console.log('not_found_status =', notFound.status);
  console.log('unauthorized_status =', unauthorized.status);

  const outPath = path.join(os.tmpdir(), 'r3b-transfer-evidence.json');
  fs.writeFileSync(
    outPath,
    JSON.stringify(
      {
        status: res.status,
        elapsedMs: elapsed,
        data: json.data,
        notFoundStatus: notFound.status,
        unauthorizedStatus: unauthorized.status,
      },
      null,
      2,
    ),
    'utf8',
  );
  console.log('JSON written to', outPath);
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
