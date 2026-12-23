/* APP-26E-HV01-R2 — synthetic technical apply+reject in authorized scratch.
 * Creates a FRESH user/portfolio in atlas_r2_scratch, seeds technical
 * fixtures via the existing seed script (distinct from owner-reserved
 * H04-A..H07-A), then: preview -> approve -> apply S04, idempotent replay,
 * reject S06, verify transactions unchanged + no duplicate revision.
 * Scratch DB only; Owner untouched. */
const { spawn, execSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const BASE = 'http://127.0.0.1:3001';
function scratchUrl() {
  const line = fs.readFileSync(path.join(ROOT, '.env'), 'utf8').match(/^DATABASE_URL=(.+)$/m)[1].trim().replace(/^["']|["']$/g, '');
  return line.replace('/atlas_dev', '/atlas_r2_scratch').replace('/atlas_local', '/atlas_r2_scratch');
}
const sleep = (ms) => new Promise(s => setTimeout(s, ms));
async function req(method, p, body, token) {
  const res = await fetch(BASE + p, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const text = await res.text(); let json = null; try { json = JSON.parse(text); } catch {}
  return { status: res.status, json };
}
function psql(sql) {
  const url = new URL(scratchUrl());
  const env = { ...process.env, PGPASSWORD: decodeURIComponent(url.password), PGHOST: '127.0.0.1', PGPORT: '5434', PGUSER: url.username, PGDATABASE: 'atlas_r2_scratch' };
  return execSync(`& "C:\\Program Files\\PostgreSQL\\18\\bin\\psql.exe" -At -c "${sql.replace(/"/g, '\\"')}"`, { encoding: 'utf8', env, shell: 'powershell.exe', cwd: ROOT }).trim();
}

(async () => {
  const pilot = spawn('node', ['scripts/start-api-pilot.cjs'], {
    cwd: ROOT,
    env: { ...process.env, DATABASE_URL: scratchUrl(), ATLAS_ASSISTED_INCOME_WRITE: 'true', ATLAS_ASSISTED_WRITE_SCRATCH_DB: 'atlas_r2_scratch', ATLAS_ASSISTED_WRITE_SCRATCH_CLUSTER_ID: '7705050434893272804', API_PORT: '3001' },
    stdio: 'ignore',
  });
  const results = [];
  const check = (n, c, x = '') => { results.push({ name: n, pass: Boolean(c), extra: String(x).slice(0, 200) }); console.log(`${c ? 'PASS' : 'FAIL'} ${n} ${x}`); };
  try {
    let ready = false;
    for (let i = 0; i < 40; i++) { try { const r = await fetch(BASE + '/ready'); if (r.ok) { ready = true; break; } } catch {} await sleep(2000); }
    if (!ready) throw new Error('pilot not ready');
    const email = `hv02r2${Date.now()}@example.test`;
    await req('POST', '/api/v1/auth/register', { name: 'HV02R2', email, password: 'scratch-password-123' });
    const login = await req('POST', '/api/v1/auth/login', { email, password: 'scratch-password-123' });
    const token = login.json?.data?.accessToken;
    check('login', Boolean(token));
    const pf = await req('POST', '/api/v1/portfolios', { name: 'HV02 R2 technical', baseCurrency: 'BRL' }, token);
    const portId = pf.json?.data?.id;
    check('portfolio created', Boolean(portId), portId);
    const seedOut = execSync(`npx tsx scripts/app-26d-r2-scratch-seed.ts ${portId}`, { encoding: 'utf8', env: { ...process.env, DATABASE_URL: scratchUrl() }, cwd: ROOT });
    const seed = JSON.parse(seedOut.trim().split('\n').pop());
    const list = await req('GET', `/api/v1/portfolios/${portId}/income-candidates?referenceDate=2026-12-19`, null, token);
    const byFp = new Map((list.json.data.candidates || []).map(c => [c.observationFingerprint, c]));
    const S04 = byFp.get(seed.fingerprints.S04);
    const S06 = byFp.get(seed.fingerprints.S06);
    check('seeded S04/S06 candidates', Boolean(S04 && S06), `S04=${S04?.ticker} S06=${S06?.ticker}`);
    const txBefore = Number(psql(`select count(*) from transactions where portfolio_id='${portId}'`));
    const revBefore = Number(psql(`select count(*) from income_event_revisions where portfolio_id='${portId}'`));
    const sumBefore = await req('GET', `/api/v1/portfolios/${portId}/income/summary?currency=BRL&referenceDate=2026-12-19`, null, token);
    const receivableBefore = sumBefore.json?.data?.receivableBalance?.netTotal;
    console.log('S04', S04?.ticker, S04?.netAmount, 'approvable', S04?.approvable, 'receivableBefore', receivableBefore);

    const appr = await req('POST', `/api/v1/portfolios/${portId}/income-candidates/${S04.candidateId}/approve`, { snapshotFingerprint: S04.previewFingerprint, idempotencyKey: 'hv02r2-approve-s04' }, token);
    const approvalId = appr.json?.data?.decisionId;
    check('approve S04', Boolean(approvalId), appr.status);
    const applied = await req('POST', `/api/v1/portfolios/${portId}/income-candidates/${S04.candidateId}/apply`, { approvalId, idempotencyKey: 'hv02r2-apply-s04' }, token);
    check('apply S04', applied.status === 200 || applied.status === 201, applied.status + ' ' + JSON.stringify(applied.json?.data || applied.json).slice(0, 160));
    const appliedReplay = await req('POST', `/api/v1/portfolios/${portId}/income-candidates/${S04.candidateId}/apply`, { approvalId, idempotencyKey: 'hv02r2-apply-s04' }, token);
    check('apply S04 idempotent replay (no duplicate)', appliedReplay.status === 200 || appliedReplay.status === 201, appliedReplay.status);

    const rej = await req('POST', `/api/v1/portfolios/${portId}/income-candidates/${S06.candidateId}/reject`, { reason: 'hv02-r2 technical rejection (distinct from H07-A)', idempotencyKey: 'hv02r2-reject-s06' }, token);
    check('reject S06 recorded', Boolean(rej.json?.data?.decisionId), rej.status);

    const txAfter = Number(psql(`select count(*) from transactions where portfolio_id='${portId}'`));
    const revAfter = Number(psql(`select count(*) from income_event_revisions where portfolio_id='${portId}'`));
    const sumAfter = await req('GET', `/api/v1/portfolios/${portId}/income/summary?currency=BRL&referenceDate=2026-12-19`, null, token);
    const receivableAfter = sumAfter.json?.data?.receivableBalance?.netTotal;
    check('transactions unchanged by income apply', txAfter === txBefore, `${txBefore}->${txAfter}`);
    check('exactly one canonical revision added', revAfter === revBefore + 1, `${revBefore}->${revAfter}`);
    console.log('receivable', receivableBefore, '->', receivableAfter, 'S04 net', S04?.netAmount);
    const out = { schemaVersion: 'app-26e-hv01-r2.synthetic.v1', generatedAt: new Date().toISOString(), portfolioId: portId, results, txBefore, txAfter, revBefore, revAfter, receivableBefore, receivableAfter, s04: { ticker: S04?.ticker, netAmount: S04?.netAmount, candidateId: S04?.candidateId }, s06: { ticker: S06?.ticker, candidateId: S06?.candidateId } };
    fs.writeFileSync(path.join(ROOT, 'hv-logs/app-26e-hv01-r2-synthetic-scratch-validation.json'), JSON.stringify(out, null, 2));
    const failed = results.filter(r => !r.pass);
    console.log(failed.length === 0 ? 'SYNTHETIC_ALL_PASS' : 'SYNTHETIC_FAILURES=' + failed.length);
    if (failed.length) process.exitCode = 1;
  } finally {
    pilot.kill('SIGTERM');
    setTimeout(() => { try { pilot.kill('SIGKILL'); } catch {} }, 2000);
  }
})().catch(e => { console.error('SYNTHETIC_FAIL', e.message); process.exit(1); });
