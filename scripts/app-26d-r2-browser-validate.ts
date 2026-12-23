/* eslint-disable no-console */
// APP-26D-R2 real-browser validation against scratch pilot + web dev.
import { execSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';

const WEB = 'http://127.0.0.1:3000';
const API = 'http://127.0.0.1:3001';
mkdirSync('hv-logs/screenshots', { recursive: true });

async function main() {
  const email = `r2ui${Date.now()}@example.test`;
  const password = 'scratch-password-123';
  await fetch(`${API}/api/v1/auth/register`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name: 'R2 UI', email, password }),
  });
  const loginRes = await fetch(`${API}/api/v1/auth/login`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  const loginJson: any = await loginRes.json();
  const token = loginJson?.data?.accessToken;
  const pfRes = await fetch(`${API}/api/v1/portfolios`, {
    method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
    body: JSON.stringify({ name: 'R2 UI Portfolio', baseCurrency: 'BRL' }),
  });
  const pfJson: any = await pfRes.json();
  const portfolioId = pfJson?.data?.id;
  console.log(`SETUP portfolio=${portfolioId}`);
  const seedOut = execSync(`npx tsx scripts/app-26d-r2-scratch-seed.ts ${portfolioId}`, { encoding: 'utf8', env: { ...process.env } });
  const seed = JSON.parse(seedOut.trim().split('\n').pop()!);
  console.log(`SEEDED account=${seed.accountId}`);

  const browser = await chromium.launch({ headless: true });
  const results: Array<{ name: string; pass: boolean; extra: string }> = [];
  const check = (name: string, pass: boolean, extra = '') => {
    results.push({ name, pass, extra: extra.slice(0, 300) });
    console.log(`${pass ? 'PASS' : 'FAIL'} ${name} ${extra}`);
  };
  try {
    // Desktop pass with real UI login
    let ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    let page = await ctx.newPage();
    page.on('dialog', async (d) => { await d.accept(); });
    const consoleErrors: string[] = [];
    page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text().slice(0, 200)); });
    page.on('response', (r) => {
      if (r.url().includes('/api/auth/')) console.log(`NET ${r.request().method()} ${r.url().slice(0, 110)} -> ${r.status()}`);
      if (r.status() >= 400) console.log(`HTTPERR ${r.request().method()} ${r.url().slice(0, 160)} -> ${r.status()}`);
    });
    await page.goto(`${WEB}/login`, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForTimeout(3000); // hydration: controlled inputs bind React state
    await page.fill('input[type="email"]', email);
    await page.fill('input[type="password"]', password);
    await page.click('button[type="submit"]');
    await page.waitForTimeout(4000);
    console.log(`AFTER_LOGIN url=${page.url()} text=${(await page.locator('body').innerText().catch(() => '')).slice(0, 300).replace(/\n/g, ' | ')}`);
    consoleErrors.length = 0; // scope console-error assertion to the /proventos segment
    await page.goto(`${WEB}/proventos`, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForSelector('[data-testid="income-review-queue"]', { timeout: 30000 }).catch(() => undefined);
    await page.waitForTimeout(3000);
    const queueVisible = await page.locator('[data-testid="income-review-queue"]').isVisible().catch(() => false);
    check('desktop review queue visible', queueVisible);
    const coverageText = await page.locator('[data-testid="provider-coverage-banner"]').innerText().catch(() => '');
    check('coverage banner partial', coverageText.includes('Cobertura parcial'), coverageText.replace(/\n/g, ' ').slice(0, 160));
    await page.screenshot({ path: 'hv-logs/screenshots/app-26d-r2-proventos-desktop.png', fullPage: true });

    // Open an approvable candidate (TESTFI2 payment-null entitled) and approve via UI
    const candidate = page.locator('[data-testid^="candidate-TESTFI2"]').first();
    const candVisible = await candidate.isVisible().catch(() => false);
    check('TESTFI2 candidate visible', candVisible);
    if (candVisible) {
      await candidate.locator('button').first().click();
      await page.waitForSelector('[data-testid="candidate-detail"]', { timeout: 10000 });
      const approveEnabled = await page.locator('[data-testid="candidate-approve"]').isEnabled();
      check('approve enabled in scratch mode', approveEnabled);
      await page.screenshot({ path: 'hv-logs/screenshots/app-26d-r2-candidate-detail-desktop.png', fullPage: true });
      await page.locator('[data-testid="candidate-approve"]').click();
      await page.waitForTimeout(5000);
      const locked = page.locator('[data-testid="income-review-queue"]');
      check('queue still visible after UI approve/apply', await locked.isVisible().catch(() => false));
      await page.screenshot({ path: 'hv-logs/screenshots/app-26d-r2-after-ui-apply-desktop.png', fullPage: true });
    }
    const postLoginErrors = consoleErrors.filter((e) => !e.includes('401'));
    check('no console errors beyond initial auth-refresh 401 (desktop)', postLoginErrors.length === 0, postLoginErrors.join(' | ').slice(0, 200));
    await ctx.close();

    // Mobile pass (same user, login again)
    ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    page = await ctx.newPage();
    await page.goto(`${WEB}/login`, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForTimeout(3000); // hydration: controlled inputs bind React state
    await page.fill('input[type="email"]', email);
    await page.fill('input[type="password"]', password);
    await page.click('button[type="submit"]');
    await page.waitForTimeout(4000);
    console.log(`AFTER_LOGIN url=${page.url()} text=${(await page.locator('body').innerText().catch(() => '')).slice(0, 300).replace(/\n/g, ' | ')}`);
    await page.goto(`${WEB}/proventos`, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForSelector('[data-testid="income-review-queue"]', { timeout: 30000 }).catch(() => undefined);
    await page.waitForTimeout(2500);
    const mobileQueue = await page.locator('[data-testid="income-review-queue"]').isVisible().catch(() => false);
    check('mobile review queue visible', mobileQueue);
    await page.screenshot({ path: 'hv-logs/screenshots/app-26d-r2-proventos-mobile.png', fullPage: true });
    await ctx.close();

    writeFileSync('hv-logs/app-26d-r2-browser-validation.json', JSON.stringify({
      schemaVersion: 'app-26d-r2.browser.v1', generatedAt: new Date().toISOString(),
      portfolioId, checks: results, consoleErrors,
    }, null, 2));
    const failed = results.filter((r) => !r.pass);
    process.exit(failed.length ? 1 : 0);
  } finally {
    await browser.close();
  }
}
main().catch((e) => { console.error('BROWSER_VALIDATE_ERROR', e instanceof Error ? e.message : String(e)); process.exit(1); });
