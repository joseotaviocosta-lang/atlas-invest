const API_BASE = 'http://127.0.0.1:3001';
const PORTFOLIO_ID = '00000000-0000-4000-8000-000000000002';
const HEADERS = {
  'Content-Type': 'application/json',
  'x-atlas-client': 'desktop-local',
};

async function get(path: string) {
  const res = await fetch(`${API_BASE}${path}`, { headers: HEADERS });
  const text = await res.text();
  let json: any = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = text;
  }
  return { status: res.status, json };
}

async function main() {
  const start = '2025-11-24';
  const end = '2026-11-24';

  for (const bench of ['CDI', 'IBOV', '']) {
    const label = bench || 'NONE';
    const q = bench ? `&benchmark=${bench}` : '';
    const perf = await get(
      `/api/v1/portfolios/${PORTFOLIO_ID}/performance?startDate=${start}&endDate=${end}${q}`,
    );
    const brl = perf.json?.data?.currencies?.BRL;
    console.log(`\n=== ${label} /performance (HTTP ${perf.status}) ===`);
    console.log(
      JSON.stringify(
        {
          twr: brl?.twr,
          xirr: brl?.xirr,
          xirrStatus: brl?.xirrStatus,
          xirrUnavailableReason: brl?.xirrUnavailableReason,
          benchmark: brl?.benchmark ?? null,
          differencePercentagePoints: brl?.differencePercentagePoints ?? null,
          status: brl?.status,
          dataAvailability: brl?.dataAvailability,
          topStatus: perf.json?.data?.status,
        },
        null,
        2,
      ),
    );

    const series = await get(
      `/api/v1/portfolios/${PORTFOLIO_ID}/performance/series?startDate=${start}&endDate=${end}${q}`,
    );
    const cur = series.json?.data?.currencies?.BRL;
    const pts = cur?.points ?? [];
    console.log(`\n=== ${label} /performance/series (HTTP ${series.status}) ===`);
    console.log(
      JSON.stringify(
        {
          topStatus: series.json?.data?.status,
          topAvailability: series.json?.data?.dataAvailability,
          currencyStatus: cur?.status,
          currencyAvailability: cur?.dataAvailability,
          benchmarkMeta: cur?.benchmark ?? null,
          points: pts.length,
          nonNullPortfolio: pts.filter((p: any) => p.portfolioReturn !== null).length,
          nonNullBenchmark: pts.filter((p: any) => p.benchmarkReturn !== null).length,
          first: pts[0] ?? null,
          last: pts[pts.length - 1] ?? null,
        },
        null,
        2,
      ),
    );
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
