/* APP-26E-HV01-R1 — read-only live diagnostic against Owner atlas_local.
 * Spawns the freshly built API bundle on loopback port 3119 with
 * ATLAS_LOCAL_OWNER_MODE, captures canonical income read models at the
 * historical (2026-11-30) and current (2026-12-19) reference dates, plus
 * monthly/upcoming/history, writes hv-logs artifacts and exits.
 * The diagnostic performs GET requests only. Zero writes to Owner. */
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const LOGS = path.join(ROOT, 'hv-logs');
const PORTFOLIO = '00000000-0000-4000-8000-000000000002';
const PORT = 3119;
const BASE = `http://127.0.0.1:${PORT}`;

function parseEnv() {
  const txt = fs.readFileSync(path.join(ROOT, '.env'), 'utf8');
  const get = (k) => {
    const m = txt.match(new RegExp('^' + k + '=(.*)$', 'm'));
    return m ? m[1].trim().replace(/^"|"$/g, '') : '';
  };
  return { dbUrl: get('DATABASE_URL'), pepper: get('REFRESH_TOKEN_PEPPER'), resetPepper: get('PASSWORD_RESET_PEPPER') };
}

async function waitReady(proc) {
  for (let i = 0; i < 90; i++) {
    if (proc.exitCode !== null) throw new Error('API exited early code=' + proc.exitCode);
    try {
      const r = await fetch(BASE + '/ready');
      if (r.ok) return;
    } catch {}
    await new Promise((s) => setTimeout(s, 1000));
  }
  throw new Error('API not ready in 90s');
}

async function getJson(p) {
  const r = await fetch(BASE + p, { headers: { 'x-atlas-client': 'desktop-local' } });
  const body = await r.json().catch(() => null);
  return { status: r.status, body };
}

(async () => {
  const env = parseEnv();
  const u = new URL(env.dbUrl);
  u.pathname = '/atlas_local';
  const childEnv = {
    ...process.env,
    DATABASE_URL: u.toString(),
    API_PORT: String(PORT),
    ATLAS_LOCAL_OWNER_MODE: 'true',
    REFRESH_TOKEN_PEPPER: env.pepper,
    PASSWORD_RESET_PEPPER: env.resetPepper,
    NODE_ENV: 'development',
  };
  const proc = spawn('node', [path.join(ROOT, 'scripts/start-api-pilot.cjs')], {
    cwd: ROOT,
    env: childEnv,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let apiLog = '';
  proc.stdout.on('data', (d) => (apiLog += d));
  proc.stderr.on('data', (d) => (apiLog += d));
  try {
    await waitReady(proc);
    const out = {};
    out.summary20261130 = await getJson(`/api/v1/portfolios/${PORTFOLIO}/income/summary?currency=BRL&referenceDate=2026-11-30`);
    out.summary20261219 = await getJson(`/api/v1/portfolios/${PORTFOLIO}/income/summary?currency=BRL&referenceDate=2026-12-19`);
    out.monthly2026 = await getJson(`/api/v1/portfolios/${PORTFOLIO}/income/monthly?year=2026&currency=BRL&referenceDate=2026-12-19`);
    out.upcoming = await getJson(`/api/v1/portfolios/${PORTFOLIO}/income/upcoming?currency=BRL&referenceDate=2026-12-19`);
    out.historyPage1 = await getJson(`/api/v1/portfolios/${PORTFOLIO}/income/history?currency=BRL&limit=100`);
    out.candidates = await getJson(`/api/v1/portfolios/${PORTFOLIO}/income-candidates`);
    fs.writeFileSync(path.join(LOGS, 'app-26e-hv01-r1-live-api-capture.json'), JSON.stringify(out, null, 2));
    const s30 = out.summary20261130.body?.data;
    const s19 = out.summary20261219.body?.data;
    console.log('HTTP summary30=' + out.summary20261130.status + ' summary19=' + out.summary20261219.status);
    console.log('TTM@2026-11-30=' + s30?.trailing12Months?.netIncome + ' window=' + s30?.trailing12Months?.windowStart + '..' + s30?.trailing12Months?.windowEnd + ' q=' + s30?.trailing12Months?.dataQuality);
    console.log('TTM@2026-12-19=' + s19?.trailing12Months?.netIncome + ' window=' + s19?.trailing12Months?.windowStart + '..' + s19?.trailing12Months?.windowEnd + ' q=' + s19?.trailing12Months?.dataQuality);
    console.log('YTD@2026-12-19=' + s19?.ytdReceived?.netTotal + ' month=' + s19?.monthReceived?.netTotal + ' monthEvents=' + s19?.monthReceived?.eventCount);
    console.log('receivable=' + s19?.receivableBalance?.netTotal + ' dated=' + s19?.receivableBalance?.datedCount + ' unknown=' + s19?.receivableBalance?.unknownPaymentDateCount + ' unknownNet=' + s19?.receivableBalance?.unknownPaymentDateNet);
    const up = out.upcoming.body?.data;
    console.log('upcoming dated=' + up?.dated?.length + ' future=' + up?.futureDated?.length + ' futureNet=' + up?.futureDatedNetTotal + ' pastDue=' + up?.pastDueUnconfirmed?.length + ' pastDueNet=' + up?.pastDueUnconfirmedNetTotal + ' unknown=' + up?.paymentDateUnknown?.length);
    const dec = out.monthly2026.body?.data?.months?.find((m) => m.competence === '2026-12');
    console.log('DEC2026 received=' + dec?.receivedNet + ' provisioned=' + dec?.provisionedNet + ' quality=' + dec?.dataQuality);
    const jan26 = out.monthly2026.body?.data?.months?.find((m) => m.competence === '2026-01');
    console.log('JAN2026 received=' + jan26?.receivedNet + ' quality=' + jan26?.dataQuality);
    console.log('candidates HTTP=' + out.candidates.status + ' writeEnabled=' + out.candidates.body?.data?.writeEnabled + ' coverage=' + JSON.stringify(out.candidates.body?.data?.coverage?.status) + ' succeeded=' + out.candidates.body?.data?.coverage?.succeededTickers?.length + '/' + out.candidates.body?.data?.coverage?.requestedCount);
    console.log('MoM=' + JSON.stringify(s19?.comparatives?.monthOverMonth));
    console.log('YoY=' + JSON.stringify(s19?.comparatives?.ytdYoY?.comparable) + ' reason=' + s19?.comparatives?.ytdYoY?.reason);
  } finally {
    proc.kill('SIGTERM');
    await new Promise((s) => setTimeout(s, 1500));
    if (proc.exitCode === null) proc.kill('SIGKILL');
    fs.writeFileSync(path.join(LOGS, 'app-26e-hv01-r1-pilot-api.log'), apiLog.slice(-8000));
  }
})().catch((e) => {
  console.error('DIAGNOSTIC_FAILED', e.message);
  process.exit(1);
});
