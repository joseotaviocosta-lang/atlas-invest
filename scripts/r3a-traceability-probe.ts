/* eslint-disable no-console */
/** APP-23D-R3A — live R3 reason -> workbench gap traceability probe. */
import { getPeriodDates, getTodayLocalDateString, PerformancePeriodPreset } from '@atlas/ui';

const API_BASE = 'http://127.0.0.1:3001';
const PORTFOLIO_ID = '00000000-0000-4000-8000-000000000002';
const HEADERS = { 'Content-Type': 'application/json', 'x-atlas-client': 'desktop-local' };
const PRESETS: PerformancePeriodPreset[] = ['1M', '3M', '6M', 'YTD', '1Y', 'INCEPTION'];

async function get<T>(url: string): Promise<T> {
  const res = await fetch(url, { headers: HEADERS });
  return (await res.json()) as T;
}

async function main(): Promise<void> {
  const today = getTodayLocalDateString();
  const incep = await get<{ data: { inceptionDate: string | null } }>(
    `${API_BASE}/api/v1/portfolios/${PORTFOLIO_ID}/performance/inception-date`,
  );
  const inceptionDate = incep.data.inceptionDate;
  const workbench = await get<{
    data: {
      gaps: Array<{ id: string; traceIds: string[]; code: string }>;
    };
  }>(`${API_BASE}/api/v1/portfolios/${PORTFOLIO_ID}/performance/evidence-gaps`);
  const workIds = new Set(
    workbench.data.gaps.flatMap((gap) => [gap.id, ...(gap.traceIds ?? [])]),
  );
  console.log('workbench gaps =', workbench.data.gaps.length, ' trace ids =', workIds.size);

  let missing = 0;
  for (const preset of PRESETS) {
    const period = getPeriodDates(preset, today, undefined, undefined, inceptionDate);
    if (!period) continue;
    const perf = await get<{
      data: {
        currencies: Record<
          string,
          { twrConfidence?: { status: string; gaps: Array<{ code: string; traceIds?: string[]; id?: string }> } }
        >;
      };
    }>(
      `${API_BASE}/api/v1/portfolios/${PORTFOLIO_ID}/performance?startDate=${period.startDate}&endDate=${period.endDate}`,
    );
    const conf = perf.data.currencies.BRL?.twrConfidence;
    for (const gap of conf?.gaps ?? []) {
      const traceIds = gap.traceIds ?? (gap.id ? [gap.id] : []);
      for (const traceId of traceIds) {
        if (!workIds.has(traceId)) {
          missing++;
          console.log('MISSING', preset, gap.code, traceId);
        }
      }
    }
    console.log(
      storageStatus(preset, conf?.status ?? '?', (conf?.gaps ?? []).length),
    );
  }
  console.log(missing === 0 ? 'TRACEABILITY_OK' : `TRACEABILITY_MISSING=${missing}`);
}

function storageStatus(preset: string, status: string, gaps: number): string {
  return `${preset}: confidence=${status} gaps=${gaps}`;
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
