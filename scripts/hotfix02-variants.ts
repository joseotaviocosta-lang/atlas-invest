const API_BASE = 'http://127.0.0.1:3001';
const PORTFOLIO_ID = '00000000-0000-4000-8000-000000000002';
const HEADERS = { 'Content-Type': 'application/json', 'x-atlas-client': 'desktop-local' };
const start = '2025-11-24';
const end = '2026-11-24';

const variants = [
  ['no param', ''],
  ['benchmark=', '&benchmark='],
  ['benchmark=NONE', '&benchmark=NONE'],
  ['benchmark=null', '&benchmark=null'],
  ['benchmark=none', '&benchmark=none'],
];

async function main() {
  for (const [label, q] of variants) {
    const res = await fetch(
      `${API_BASE}/api/v1/portfolios/${PORTFOLIO_ID}/performance/series?startDate=${start}&endDate=${end}${q}`,
      { headers: HEADERS },
    );
    const text = await res.text();
    let json: any;
    try {
      json = JSON.parse(text);
    } catch {
      json = text;
    }
    const cur = json?.data?.currencies?.BRL;
    console.log(
      `${label}: HTTP ${res.status} points=${cur?.points?.length ?? 'n/a'} code=${json?.code ?? ''} msg=${(json?.message ?? '').slice(0, 90)}`,
    );
  }
}

main().catch(console.error);
