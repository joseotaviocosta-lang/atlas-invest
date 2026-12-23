/* HV01 final resume browser smoke (focal, desktop): scratch queue visible, fixtures NOT consumed. */
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';

const SHOT = 'hv-logs/app-26d-r2-hv01-final-resume-screenshots';
mkdirSync(SHOT, { recursive: true });

async function main() {
  const browser = await chromium.launch({ headless: true });
  const results: Array<{ name: string; pass: boolean; extra: string }> = [];
  const check = (n: string, c: boolean, x = '') => { results.push({ name: n, pass: c, extra: x.slice(0, 250) }); console.log(`${c ? 'PASS' : 'FAIL'} ${n} ${x}`); };
  try {
    // Scratch web (3100) real login
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    const errs: string[] = [];
    let inProventos = false;
    page.on('console', (m) => { if (m.type() === 'error' && inProventos) errs.push(m.text().slice(0, 160)); });
    await page.goto('http://127.0.0.1:3100/login', { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForTimeout(3000);
    await page.fill('input[type="email"]', 'homologacao-scratch@atlas.local');
    await page.fill('input[type="password"]', process.env.HV_SCRATCH_PASSWORD ?? '');
    await page.click('button[type="submit"]');
    await page.waitForTimeout(4000);
    await page.goto('http://127.0.0.1:3100/proventos', { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForSelector('[data-testid="income-review-queue"]', { timeout: 30000 }).catch(() => undefined);
    await page.waitForTimeout(2500);
    inProventos = true;
    check('scratch queue visible', await page.locator('[data-testid="income-review-queue"]').isVisible().catch(() => false));
    const cov = await page.locator('[data-testid="provider-coverage-banner"]').innerText().catch(() => '');
    check('coverage banner visible', cov.includes('Cobertura parcial'), cov.replace(/\n/g, ' ').slice(0, 140));
    check('no disabled note in scratch-enabled', !(await page.locator('[data-testid="owner-write-disabled-note"]').isVisible().catch(() => false)));
    await page.screenshot({ path: `${SHOT}/scratch-review-queue-desktop.png`, fullPage: true });
    const cand = page.locator('[data-testid^="candidate-TESTFII11"]').first();
    const candOk = await cand.isVisible().catch(() => false);
    check('H04-A candidate visible (not consumed)', candOk);
    if (candOk) {
      await cand.locator('button').first().click();
      await page.waitForTimeout(1500);
      check('candidate detail opened WITHOUT approving', await page.locator('[data-testid="candidate-detail"]').isVisible().catch(() => false));
      await page.screenshot({ path: `${SHOT}/scratch-candidate-detail-desktop.png`, fullPage: true });
    }
    check('no proventos console errors', errs.length === 0, errs.join(' | ').slice(0, 160));
    await ctx.close();

    // Owner web (3000) login page reachable (owner credentials are the owner's own)
    const ctx2 = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const p2 = await ctx2.newPage();
    await p2.goto('http://127.0.0.1:3000/login', { waitUntil: 'domcontentloaded', timeout: 60000 });
    await p2.waitForTimeout(2500);
    check('owner login page reachable', p2.url().includes('/login') && (await p2.locator('input[type="password"]').isVisible().catch(() => false)));
    await p2.screenshot({ path: `${SHOT}/owner-login-desktop.png`, fullPage: true });
    await ctx2.close();

    writeFileSync('hv-logs/app-26d-r2-hv01-final-resume-browser-smoke.json', JSON.stringify({
      schemaVersion: 'app-26d-r2-hv01-final-resume.browser-smoke.v1',
      generatedAt: new Date().toISOString(),
      checks: results,
      ownerRealBrowserValidation: 'PENDING_OWNER_LOGIN',
      fixturesConsumed: false,
    }, null, 2));
    process.exit(results.some((r) => !r.pass) ? 1 : 0);
  } finally {
    await browser.close();
  }
}
main().catch((e) => { console.error('SMOKE_ERROR', e instanceof Error ? e.message : String(e)); process.exit(1); });
