/* eslint-disable no-console */
// APP-26D-R2 scratch seed (synthetic fixtures only). Usage:
//   tsx scripts/app-26d-r2-scratch-seed.ts <portfolioId>
import { createHash } from 'node:crypto';
import { PrismaClient } from '@prisma/client';

const portfolioId = process.argv[2];
if (!portfolioId) throw new Error('portfolioId required');
const url = process.env.DATABASE_URL;
if (!url || !url.includes('atlas_r2_scratch')) throw new Error('STOP: scratch DATABASE_URL required (atlas_r2_scratch)');

const FALLBACK = '00000000-0000-4000-8000-0000000000aa';
void FALLBACK;
const prisma = new PrismaClient({ datasources: { db: { url } } });

function fp(seed: string): string {
  return createHash('sha256').update(seed).digest('hex');
}
function d(iso: string): Date {
  const [y, m, dd] = iso.split('-').map(Number);
  return new Date(Date.UTC(y!, m! - 1, dd!));
}

async function main() {
  const inst = await prisma.institution.create({ data: { name: 'R2 Scratch Broker', type: 'BROKERAGE', country: 'BR' } });
  const account = await prisma.account.create({
    data: { portfolioId, institutionId: inst.id, name: 'Scratch BRL', currency: 'BRL', status: 'ACTIVE' },
  });
  const assets: Record<string, string> = {};
  const mkAsset = async (ticker: string, type: string, currency = 'BRL') => {
    const a = await prisma.asset.upsert({
      where: { ticker_exchange: { ticker, exchange: 'B3' } },
      create: { ticker, name: `${ticker} Scratch`, type, currency, exchange: 'B3' },
      update: {},
    });
    assets[ticker] = a.id;
    return a.id;
  };
  const buy = async (ticker: string, qty: string, price: string, tradeDate: string) => {
    await prisma.transaction.create({
      data: {
        portfolioId, accountId: account.id, assetId: assets[ticker]!, type: 'BUY',
        tradeDate: d(tradeDate), settlementDate: d(tradeDate), source: 'MANUAL',
        quantity: qty as any, unitPrice: price as any, amount: (Number(qty) * Number(price)) as any,
        currency: 'BRL', createdAt: new Date(), updatedAt: new Date(),
      } as any,
    });
  };

  await mkAsset('TESTFII11', 'FII');
  await mkAsset('TESTSTK3', 'STOCK');
  await mkAsset('TESTFI2', 'FII');
  await mkAsset('TESTCNF3', 'STOCK');
  await mkAsset('TESTREV3', 'STOCK');
  await mkAsset('TESTAMB3', 'STOCK');
  await mkAsset('TESTNOE3', 'STOCK');

  await buy('TESTFII11', '1000', '10', '2026-01-05');
  await buy('TESTSTK3', '200', '30', '2026-01-05');
  await buy('TESTFI2', '500', '20', '2026-01-05');
  await buy('TESTCNF3', '100', '50', '2026-01-05');
  await buy('TESTREV3', '1000', '10', '2026-01-05');
  await buy('TESTAMB3', '100', '10', '2026-01-05');
  await buy('TESTNOE3', '100', '10', '2026-12-10'); // after recordDate below

  const canonical = async (ticker: string, identityKey: string, incomeType: string, status: string, sourceType: string, perUnit: string, qty: string, gross: string, paymentDate: string | null, recordDate: string | null = null) => {
    await prisma.incomeEventRevisionRecord.create({
      data: {
        portfolioId, accountId: account.id, assetId: assets[ticker]!, identityKey, revisionNumber: 1,
        incomeType, status, currency: 'BRL', declaredDate: recordDate ? d(recordDate) : null,
        recordDate: recordDate ? d(recordDate) : null, paymentDate: paymentDate ? d(paymentDate) : null,
        eligibleQuantity: qty as any, amountPerUnit: perUnit as any, grossAmount: gross as any,
        netAmount: gross as any, sourceType, sourceName: sourceType, observedAt: new Date(),
      } as any,
    });
  };
  // S05 conflict canonical (B3 tier 100)
  await canonical('TESTCNF3', 'INC:scratch-conflict-1', 'DIVIDEND', 'PAID', 'B3_FILE', '0.095', '1471', '139.745', '2026-12-14');
  // S06 revision canonical (MANUAL tier 30)
  await canonical('TESTREV3', 'INC:scratch-revision-1', 'DIVIDEND', 'PAYABLE', 'MANUAL', '0.10', '1000', '100', '2026-12-28', '2026-11-30');
  // S07 ambiguous canonical pair (same paymentDate/type/asset)
  await canonical('TESTAMB3', 'INC:scratch-amb-1', 'DIVIDEND', 'PAYABLE', 'MANUAL', '0.10', '100', '10', '2026-12-28');
  await canonical('TESTAMB3', 'INC:scratch-amb-2', 'DIVIDEND', 'PAYABLE', 'MANUAL', '0.20', '100', '20', '2026-12-28');

  const run = await prisma.incomeProviderSyncRunRecord.create({
    data: {
      portfolioId, provider: 'brapi.dev', mode: 'DRY_RUN', status: 'PARTIAL',
      startedAt: new Date(), finishedAt: new Date(),
      requestedAssets: ['TESTFII11', 'TESTSTK3', 'TESTFI2', 'TESTCNF3', 'TESTREV3', 'TESTAMB3', 'TESTNOE3', 'TESTFAIL3'],
      fetchedCount: 7, normalizedCount: 7,
      errorSummary: 'PROVIDER_SYMBOL_REJECTED: Provider rejected symbol TESTFAIL3 (per-symbol rejection).',
    } as any,
  });

  const obs = async (ticker: string, incomeType: string, rawRate: string | null, recordDate: string | null, paymentDate: string | null, declaredDate: string | null, currency = 'BRL') => {
    const fingerprint = fp(`scratch:${ticker}:${incomeType}:${rawRate}:${recordDate}:${paymentDate}:${currency}`);
    await prisma.incomeEventObservationRecord.create({
      data: {
        portfolioId, syncRunId: run.id, observationFingerprint: fingerprint, provider: 'brapi.dev',
        providerEventId: null, providerSourceType: 'COMMERCIAL_MARKET_DATA', sourceAuthorityTier: 50,
        ticker, assetId: assets[ticker] ?? null, normalizedIncomeType: incomeType, currency,
        declaredDate: declaredDate ? d(declaredDate) : null, recordDate: recordDate ? d(recordDate) : null,
        paymentDate: paymentDate ? d(paymentDate) : null, rawRate: rawRate as any,
        rawPayloadHash: fp(`payload:${fingerprint}`), adapterVersion: 'BRAPI_INCOME_V2_R1',
        observedAt: new Date(), normalizedPayload: { ticker, rawLabel: incomeType } as any,
      } as any,
    });
    return fingerprint;
  };

  const fps: Record<string, string> = {};
  fps.S01 = await obs('TESTFII11', 'FII_INCOME', '0.10', '2026-11-30', '2026-12-28', '2026-11-30');
  fps.S02 = await obs('TESTSTK3', 'DIVIDEND', '1.5', '2026-12-21', '2027-03-22', '2026-12-02');
  fps.S03 = await obs('TESTFII11', 'FII_INCOME', '0.095', '2026-10-30', '2026-11-16', '2026-10-30');
  fps.S04 = await obs('TESTFI2', 'FII_INCOME', '0.05', '2026-11-30', null, '2026-11-30');
  fps.S05 = await obs('TESTCNF3', 'DIVIDEND', '0.095', '2026-11-30', '2026-12-14', '2026-11-30');
  fps.S06 = await obs('TESTREV3', 'DIVIDEND', '0.12', '2026-11-30', '2026-12-28', '2026-11-30');
  fps.S07 = await obs('TESTAMB3', 'DIVIDEND', '0.15', '2026-11-30', '2026-12-28', '2026-11-30');
  fps.S08 = await obs('TESTNOE3', 'DIVIDEND', '0.20', '2026-11-30', '2026-12-14', '2026-11-30');
  fps.S17 = await obs('TESTSTK3', 'JCP', '2.0', '2026-11-30', '2026-12-28', '2026-11-30', 'USD');

  console.log(JSON.stringify({ accountId: account.id, syncRunId: run.id, assets, fingerprints: fps }));
}

main().then(() => prisma.$disconnect()).catch(async (e) => { console.error('SEED_ERROR', e instanceof Error ? e.message : String(e)); await prisma.$disconnect(); process.exit(1); });
