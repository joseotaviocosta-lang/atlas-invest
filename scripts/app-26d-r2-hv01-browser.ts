/* eslint-disable no-console */
// APP-26D-R2-HV01 browser validation (scratch pilot). Mode: enabled|disabled.
import { execSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';

const WEB = 'http://127.0.0.1:3000';
const API = 'http://127.0.0.1:3001';
const MODE = process.argv[2] ?? 'enabled';
const SHOT = 'hv-logs/app-26d-r2-hv01-screenshots';
mkdirSync(SHOT, { recursive: true });

async function main() {
  const email = `r2hvui${Date.now()}@example.test`;
  const password = 'scratch-password-123';
  await fetch(`${API}/api/v1/auth/register`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: 'HV UI', email, password }) });
  const loginRes = await fetch(`${API}/api/v1/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password }) });
  const token = (await loginRes.json())?.data?.accessToken;
  const pfRes = await fetch(`${API}/api/v1/portfolios`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` }, body: JSON.stringify({ name: 'HV UI Portfolio', baseCurrency: 'BRL' }) });
  const portfolioId = (await pfRes.json())?.data?.id;
  execSync(`npx tsx scripts/app-26d-r2-scratch-seed.ts ${portfolioId}`, { encoding: 'utf8', env: { ...process.env } });

  const browser = await chromium.launch({ headless: true });
  const results: Array<{ name: string; pass: boolean; extra: string }> = [];
  const check = (n: string, c: boolean, x = '') => { results.push({ name: n, pass: c, extra: x.slice(0, 250) }); console.log(`${c ? 'PASS' : 'FAIL'} ${n} ${x}`); };

  async function loginAndOpen(page: any) {
    await page.goto(`${WEB}/login`, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForTimeout(3000);
    await page.fill('input[type="email"]', email);
    await page.fill('input[type="password"]', password);
    await page.click('button[type="submit"]');
    await page.waitForTimeout(4000);
    await page.goto(`${WEB}/proventos`, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForSelector('[data-testid="income-review-queue"]', { timeout: 30000 }).catch(() => undefined);
    await page.waitForTimeout(2500);
  }

  try {
    // Desktop
    let ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    let page = await ctx.newPage();
    page.on('dialog', async (d) => { await d.accept(); });
    const proventosErrors: string[] = [];
    let inProventos = false;
    page.on('console', (m) => { if (m.type() === 'error' && inProventos) proventosErrors.push(m.text().slice(0, 160)); });
    await loginAndOpen(page);
    inProventos = true;
    check('desktop queue visible', await page.locator('[data-testid="income-review-queue"]').isVisible().catch(() => false));
    const cov = await page.locator('[data-testid="provider-coverage-banner"]').innerText().catch(() => '');
    check('desktop coverage banner', cov.includes('Cobertura parcial'), cov.replace(/\n/g, ' ').slice(0, 140));
    if (MODE === 'disabled') {
      const note = await page.locator('[data-testid="owner-write-disabled-note"]').isVisible().catch(() => false);
      check('disabled-mode note visible', note);
      await page.screenshot({ path: `${SHOT}/owner-write-disabled.png`, fullPage: true });
    }
    await page.screenshot({ path: `${SHOT}/scratch-dashboard-before.png`, fullPage: true });
    const cand = page.locator('[data-testid^="candidate-TESTFI2"]').first();
    const candOk = await cand.isVisible().catch(() => false);
    check('candidate TESTFI2 visible', candOk);
    if (candOk) {
      await cand.locator('button').first().click();
      await page.waitForSelector('[data-testid="candidate-detail"]', { timeout: 10000 });
      await page.screenshot({ path: `${SHOT}/scratch-candidate-detail.png`, fullPage: true });
      const approveBtn = page.locator('[data-testid="candidate-approve"]');
      if (MODE === 'enabled') {
        check('approve enabled (scratch enabled)', await approveBtn.isEnabled());
        await approveBtn.click();
        await page.waitForTimeout(5000);
        check('after UI approve queue visible', await page.locator('[data-testid="income-review-queue"]').isVisible().catch(() => false));
        await page.screenshot({ path: `${SHOT}/scratch-application-success.png`, fullPage: true });
      } else {
        check('approve disabled (disabled mode)', !(await approveBtn.isEnabled().catch(() => false)));
      }
    }
    // Conflict candidate visibility
    const conflict = page.locator('[data-testid^="candidate-TESTCNF3"]').first();
    if (await conflict.isVisible().catch(() => false)) {
      await conflict.screenshot({ path: `${SHOT}/scratch-source-conflict.png` }).catch(() => undefined);
      check('conflict candidate visible', true);
    }
    check('no proventos console errors', proventosErrors.length === 0, proventosErrors.join(' | ').slice(0, 160));
    await ctx.close();

    // Notebook 1280x800 (queue only)
    ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    page = await ctx.newPage();
    await loginAndOpen(page);
    check('notebook queue visible', await page.locator('[data-testid="income-review-queue"]').isVisible().catch(() => false));
    await page.screenshot({ path: `${SHOT}/notebook-review-queue.png`, fullPage: true });
    await ctx.close();

    // Mobile
    ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    page = await ctx.newPage();
    await loginAndOpen(page);
    check('mobile queue visible', await page.locator('[data-testid="income-review-queue"]').isVisible().catch(() => false));
    await page.screenshot({ path: `${SHOT}/mobile-review-queue.png`, fullPage: true });
    const mcand = page.locator('[data-testid^="candidate-TESTFI2"]').first();
    if (await mcand.isVisible().catch(() => false)) {
      await mcand.locator('button').first().click();
      await page.waitForTimeout(1500);
      await page.screenshot({ path: `${SHOT}/mobile-candidate-detail.png`, fullPage: true });
      check('mobile candidate detail opened', await page.locator('[data-testid="candidate-detail"]').isVisible().catch(() => false));
    }
    await ctx.close();

    writeFileSync(`hv-logs/app-26d-r2-hv01-browser-${MODE}.json`, JSON.stringify({
      schemaVersion: 'app-26d-r2-hv01.browser.v1', generatedAt: new Date().toISOString(), mode: MODE,
      portfolioId, checks: results, proventosErrors,
    }, null, 2));
    process.exit(results.some((r) => !r.pass) ? 1 : 0);
  } finally {
    await browser.close();
  }
}
main().catch((e) => { console.error('HV_BROWSER_ERROR', e instanceof Error ? e.message : String(e)); process.exit(1); });
