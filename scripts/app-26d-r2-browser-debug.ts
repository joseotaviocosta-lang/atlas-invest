import { chromium } from 'playwright';
async function main() {
const b = await chromium.launch({ headless: true });
const p = await b.newPage();
p.on('response', (r) => { if (r.url().includes('/api/')) console.log('NET', r.request().method(), r.url().slice(0, 130), r.status()); });
p.on('console', (m) => { if (m.type() === 'error') console.log('CONSOLE', m.text().slice(0, 200)); });
await p.goto('http://127.0.0.1:3000/login', { waitUntil: 'domcontentloaded', timeout: 60000 });
await p.waitForTimeout(2500);
console.log('inputs', await p.locator('input').count());
const types = await p.locator('input').evaluateAll((els) => els.map((e) => (e as HTMLInputElement).type + ':' + (e as HTMLInputElement).name));
console.log('inputTypes', types);
await p.fill('input[type="email"]', 'debug@example.test');
await p.fill('input[type="password"]', 'scratch-password-123');
console.log('emailVal', await p.locator('input[type="email"]').inputValue());
console.log('passValLen', (await p.locator('input[type="password"]').inputValue()).length);
const btn = p.locator('button[type="submit"]');
console.log('submitCount', await btn.count(), 'disabled', await btn.first().isDisabled().catch(() => 'err'), 'text', await btn.first().innerText().catch(() => ''));
await btn.first().click();
await p.waitForTimeout(5000);
console.log('url', p.url());
console.log((await p.locator('body').innerText()).slice(0, 500).replace(/\n/g, ' | '));
await b.close();

}
main().catch(e=>{console.error(e);process.exit(1)});
