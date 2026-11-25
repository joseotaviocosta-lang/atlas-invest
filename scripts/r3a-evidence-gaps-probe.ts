/* eslint-disable no-console */
/** APP-23D-R3A — read-only evidence-gaps endpoint probe. */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const API_BASE = 'http://127.0.0.1:3001';
const PORTFOLIO_ID = '00000000-0000-4000-8000-000000000002';
const HEADERS = { 'Content-Type': 'application/json', 'x-atlas-client': 'desktop-local' };

interface Gap {
  id: string;
  traceIds: string[];
  scope: string;
  code: string;
  severity: string;
  status: string;
  titleKey: string;
  fromDate: string;
  toDate: string | null;
  affectedTickers: string[];
  impactedMetrics: string[];
  affectedPresets: string[];
  evidencePresent: Array<{ type: string; labelKey: string }>;
  evidenceMissing: Array<{ type: string; labelKey: string }>;
  recommendedActionKey: string;
}

async function main(): Promise<void> {
  const started = Date.now();
  const res = await fetch(
    `${API_BASE}/api/v1/portfolios/${PORTFOLIO_ID}/performance/evidence-gaps`,
    { headers: HEADERS },
  );
  const text = await res.text();
  const json = JSON.parse(text) as {
    data: {
      portfolioId: string;
      summary: Record<string, number>;
      gaps: Gap[];
    };
  };
  const elapsed = Date.now() - started;
  console.log('HTTP', res.status, 'elapsed_ms', elapsed);
  console.log('summary =', JSON.stringify(json.data.summary));
  console.log('gaps =', json.data.gaps.length);
  for (const gap of json.data.gaps) {
    console.log(
      JSON.stringify({
        id: gap.id,
        traceIds: gap.traceIds,
        scope: gap.scope,
        code: gap.code,
        severity: gap.severity,
        status: gap.status,
        from: gap.fromDate,
        to: gap.toDate,
        tickers: gap.affectedTickers,
        metrics: gap.impactedMetrics,
        presets: gap.affectedPresets,
        present: gap.evidencePresent.map((item) => item.labelKey),
        missing: gap.evidenceMissing.map((item) => item.labelKey),
        action: gap.recommendedActionKey,
      }),
    );
  }
  const outPath = path.join(os.tmpdir(), 'r3a-evidence-gaps.json');
  fs.writeFileSync(outPath, JSON.stringify(json, null, 2), 'utf8');
  console.log('JSON written to', outPath);
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
