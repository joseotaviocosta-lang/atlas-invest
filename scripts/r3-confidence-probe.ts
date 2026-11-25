/* eslint-disable no-console */
/**
 * APP-23D-R3 — read-only confidence probe for all six domestic presets.
 * Prints TWR confidence, opening confidence, XIRR confidence and series
 * confidence from the live API. Performs no writes.
 */
import { getPeriodDates, getTodayLocalDateString, PerformancePeriodPreset } from '@atlas/ui';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const API_BASE = 'http://127.0.0.1:3001';
const PORTFOLIO_ID = '00000000-0000-4000-8000-000000000002';
const HEADERS = { 'Content-Type': 'application/json', 'x-atlas-client': 'desktop-local' };
const PRESETS: PerformancePeriodPreset[] = ['1M', '3M', '6M', 'YTD', '1Y', 'INCEPTION'];

interface Gap {
  code: string;
  severity: string;
  fromDate: string;
  toDate: string | null;
  ongoing: boolean;
  affectedTickers: string[];
  impacts: string[];
}
interface Confidence {
  status: string;
  gaps: Gap[];
}

async function get<T>(endpoint: string): Promise<{ status: number; json: T }> {
  const res = await fetch(`${API_BASE}${endpoint}`, { headers: HEADERS });
  const text = await res.text();
  return { status: res.status, json: JSON.parse(text) as T };
}

function summary(gaps: Gap[]): string {
  return gaps
    .map((g) => `${g.code}[${g.severity}](impacts=${g.impacts.join('|')})`)
    .join(' ; ');
}

async function main(): Promise<void> {
  const today = getTodayLocalDateString();
  const incepRes = await get<{ data: { inceptionDate: string | null } }>(
    `/api/v1/portfolios/${PORTFOLIO_ID}/performance/inception-date`,
  );
  const inceptionDate = incepRes.json.data.inceptionDate;
  console.log('today =', today, ' inceptionDate =', inceptionDate);

  const rows: Array<Record<string, unknown>> = [];

  for (const preset of PRESETS) {
    const period = getPeriodDates(preset, today, undefined, undefined, inceptionDate);
    if (!period) {
      console.log(`\n### ${preset}: no period (inception missing)`);
      continue;
    }
    const perf = await get<{
      data: {
        period: { startDate: string; endDate: string };
        status: string;
        dataAvailability: string;
        currencies: Record<
          string,
          {
            twr: string | null;
            xirr: string | null;
            twrStatus: string;
            xirrUnavailableReason?: string | null;
            twrConfidence?: Confidence;
            openingConfidence?: Confidence;
            xirrConfidence?: { status: string; reason: string | null };
            benchmark?: { return: string | null; status: string } | null;
          }
        >;
      };
    }>(
      `/api/v1/portfolios/${PORTFOLIO_ID}/performance?startDate=${period.startDate}&endDate=${period.endDate}`,
    );
    const series = await get<{
      data: {
        status: string;
        dataAvailability: string;
        currencies: Record<
          string,
          {
            granularity: string;
            seriesConfidence?: Confidence;
            points: Array<{ date: string; portfolioReturn: string | null }>;
          }
        >;
      };
    }>(
      `/api/v1/portfolios/${PORTFOLIO_ID}/performance/series?startDate=${period.startDate}&endDate=${period.endDate}`,
    );

    const brl = perf.json.data.currencies.BRL;
    const sbrl = series.json.data.currencies.BRL;
    console.log(`\n### ${preset} (${period.startDate} -> ${period.endDate})`);
    console.log('  http perf/series =', perf.status, '/', series.status);
    console.log('  TWR =', brl?.twr, ' status=', brl?.twrStatus);
    console.log('  twrConfidence =', brl?.twrConfidence?.status, '|', summary(brl?.twrConfidence?.gaps ?? []));
    console.log(
      '  openingConfidence =',
      brl?.openingConfidence?.status,
      '|',
      summary(brl?.openingConfidence?.gaps ?? []),
    );
    console.log(
      '  xirrConfidence =',
      brl?.xirrConfidence?.status,
      '| reason=',
      brl?.xirrConfidence?.reason,
    );
    console.log(
      '  seriesConfidence =',
      sbrl?.seriesConfidence?.status,
      '| points=',
      sbrl?.points?.length ?? 0,
      '| granularity=',
      sbrl?.granularity,
    );
    console.log('  series reasons =', summary(sbrl?.seriesConfidence?.gaps ?? []));

    rows.push({
      preset,
      period,
      twr: brl?.twr ?? null,
      twrStatus: brl?.twrStatus ?? null,
      twrConfidence: brl?.twrConfidence ?? null,
      openingConfidence: brl?.openingConfidence ?? null,
      xirr: brl?.xirr ?? null,
      xirrConfidence: brl?.xirrConfidence ?? null,
      seriesConfidence: sbrl?.seriesConfidence ?? null,
      seriesPoints: sbrl?.points?.length ?? 0,
      seriesGranularity: sbrl?.granularity ?? null,
    });
  }

  // Benchmark regression on 1Y.
  const oneYear = getPeriodDates('1Y', today, undefined, undefined, inceptionDate)!;
  for (const bench of ['CDI', 'IBOV']) {
    const res = await get<{
      data: {
        currencies: Record<
          string,
          { twr: string | null; benchmark?: { id: string; return: string | null; status: string } | null; twrConfidence?: Confidence }
        >;
      };
    }>(
      `/api/v1/portfolios/${PORTFOLIO_ID}/performance?startDate=${oneYear.startDate}&endDate=${oneYear.endDate}&benchmark=${bench}`,
    );
    const b = res.json.data.currencies.BRL;
    console.log(
      `\n### 1Y ${bench}: TWR=${b?.twr} benchmark=${b?.benchmark?.return} ${b?.benchmark?.status} confidence=${b?.twrConfidence?.status}`,
    );
  }

  const outPath = path.join(os.tmpdir(), 'r3-confidence-probe.json');
  fs.writeFileSync(outPath, JSON.stringify({ today, inceptionDate, rows }, null, 2), 'utf8');
  console.log('\nJSON written to', outPath);
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
