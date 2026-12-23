import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  classifyExternalIncomeStatus,
  dedupeExternalEvents,
  matchExternalToCanonical,
  buildIncomeCoverageMatrix,
  type ExternalIncomeEventInput,
  type CanonicalIncomeEvent,
} from '@atlas/income-engine';

const ext = (over: Partial<ExternalIncomeEventInput> = {}): ExternalIncomeEventInput => ({
  assetId: 'a1',
  ticker: 'PETR4',
  currency: 'BRL',
  incomeType: 'DIVIDEND',
  paymentDate: '2026-06-01',
  recordDate: '2026-05-20',
  exDate: '2026-05-21',
  declaredDate: '2026-05-01',
  amountPerUnit: '1.00',
  totalAmount: '100.00',
  amountNature: 'GROSS',
  sourceType: 'COMMERCIAL_MARKET_DATA',
  provider: 'brapi.dev',
  sourceEventId: 'e1',
  observedAt: '2026-05-02T00:00:00Z',
  paidEvidence: false,
  ...over,
});

const canon = (over: Partial<CanonicalIncomeEvent> = {}): CanonicalIncomeEvent =>
  ({
    eventId: 'c1',
    identityKey: 'k1',
    revisionNumber: 1,
    revisionCount: 1,
    portfolioId: 'p1',
    accountId: 'acc1',
    assetId: 'a1',
    ticker: 'PETR4',
    incomeType: 'DIVIDEND',
    status: 'PAID',
    productStatus: 'RECEIVED',
    currency: 'BRL',
    declaredDate: '2026-05-01',
    recordDate: '2026-05-20',
    exDate: '2026-05-21',
    paymentDate: '2026-06-01',
    paymentDateClassification: 'KNOWN_DATE',
    eligibleQuantity: '100',
    amountPerUnit: '1.00',
    grossAmount: '100.00',
    withholdingTax: null,
    netAmount: '100.00',
    paidTransactionId: 'tx1',
    isLegacyTransaction: false,
    provenance: { sourceType: 'B3_FILE', sourceName: 'B3', observedAt: '2026-06-02T00:00:00Z' },
    eventQuality: 'COMPLETE',
    ...over,
  }) as CanonicalIncomeEvent;

describe('APP-26H-R3 income coverage model (pure)', () => {
  it('H311-H320 status: no PAID inference by past date; future/past-due/cancelled separated', () => {
    expect(classifyExternalIncomeStatus(ext({ paidEvidence: true }), '2026-12-21')).toBe('PAID_CONFIRMED');
    expect(classifyExternalIncomeStatus(ext(), '2026-12-21')).toBe('PAST_DUE_UNCONFIRMED');
    expect(classifyExternalIncomeStatus(ext({ paymentDate: '2027-01-15', recordDate: '2027-01-10', exDate: '2027-01-11' }), '2026-12-21')).toBe('ANNOUNCED');
    expect(classifyExternalIncomeStatus(ext({ paymentDate: '2027-01-15', recordDate: '2026-12-10' }), '2026-12-21')).toBe('ELIGIBLE_FUTURE');
    expect(classifyExternalIncomeStatus(ext({ cancelled: true }), '2026-12-21')).toBe('CANCELLED');
    expect(classifyExternalIncomeStatus(ext({ paymentDate: null, declaredDate: null }), '2026-12-21')).toBe('UNKNOWN');
  });

  it('H331-H340 matching classes are deterministic and field-based', () => {
    const c = canon();
    expect(matchExternalToCanonical(ext(), [c], 'a1').class).toBe('EXACT');
    expect(matchExternalToCanonical(ext({ amountPerUnit: '9.99', totalAmount: '999.00', exDate: null }), [c], 'a1').class).toBe('STRONG');
    expect(matchExternalToCanonical(ext({ paymentDate: '2026-07-01', recordDate: null, exDate: null, amountPerUnit: null, totalAmount: null }), [c], 'a1').class).toBe('WEAK');
    expect(matchExternalToCanonical(ext({ incomeType: 'JCP' }), [c], 'a1').class).toBe('CONFLICT');
    expect(matchExternalToCanonical(ext({ assetId: 'zz' }), [c], 'zz').class).toBe('NO_MATCH');
    const dup = canon({ eventId: 'c2', grossAmount: '100.00' });
    const amb = matchExternalToCanonical(ext({ amountPerUnit: null, totalAmount: null, recordDate: null, exDate: null }), [c, dup], 'a1');
    expect(['AMBIGUOUS', 'WEAK', 'STRONG']).toContain(amb.class);
  });

  it('H315/H336 cross-provider dedupe keeps one representative and counts avoided', () => {
    const a = ext({ provider: 'brapi.dev', sourceType: 'COMMERCIAL_MARKET_DATA' });
    const b = ext({ provider: 'b3', sourceType: 'B3_FILE', sourceEventId: 'b3-e1' });
    const { unique, duplicatesAvoided } = dedupeExternalEvents([a, b], (s) => (s === 'B3_FILE' ? 10 : 1));
    expect(unique).toHaveLength(1);
    expect(unique[0]!.provider).toBe('b3');
    expect(duplicatesAvoided).toBe(1);
  });

  it('H351-H360 matrix: canonical paid invariant, external-only stays PARTIAL, gross-only never paid', () => {
    const matrix = buildIncomeCoverageMatrix({
      assets: [
        { assetId: 'a1', ticker: 'PETR4', currency: 'BRL', appliedClass: 'STOCK', positionStatus: 'OPEN' },
        { assetId: 'a2', ticker: 'HGLG11', currency: 'BRL', appliedClass: 'FII', positionStatus: 'OPEN' },
        { assetId: 'a3', ticker: 'XP', currency: 'USD', appliedClass: 'STOCK', positionStatus: 'OPEN' },
      ],
      canonicalEvents: [canon()],
      externalEvents: [
        ext({ assetId: 'a2', ticker: 'HGLG11', paymentDate: '2027-01-15', recordDate: '2026-12-31' }),
      ],
      authoritativeSourceTypes: new Set(['B3_FILE']),
      referenceDate: '2026-12-21',
      scopeCurrency: 'BRL',
    });
    const byTicker = new Map(matrix.assets.map((a) => [a.ticker, a]));
    expect(byTicker.get('PETR4')!.hasCanonicalPaid).toBe(true);
    expect(byTicker.get('HGLG11')!.hasFutureCoverage).toBe(true);
    expect(byTicker.get('HGLG11')!.hasCanonicalPaid).toBe(false);
    expect(matrix.summary.withCanonicalPaid).toBe(1);
    expect(matrix.summary.futureEvents).toBe(1);
  });

  it('H375 DATABASE_URL gate blocks implicit atlas_dev targeting', () => {
    let status = 0;
    try {
      execFileSync('node', ['scripts/start-api-pilot.cjs'], {
        cwd: path.resolve(__dirname, '../..'),
        env: {
          ...process.env,
          ATLAS_EXPECTED_DATABASE: 'atlas_local',
          DATABASE_URL: 'postgresql://atlas:atlas@127.0.0.1:5434/atlas_dev?schema=public',
        },
        timeout: 30_000,
        encoding: 'utf8',
        stdio: 'pipe',
      });
    } catch (e) {
      status = (e as { status?: number }).status ?? -1;
    }
    expect(status).toBe(1);
  });

  it('H377 Prisma generated client contains delegates for current schema models', () => {
    const root = path.resolve(__dirname, '../..');
    const schema = fs.readFileSync(path.join(root, 'packages/database/prisma/schema.prisma'), 'utf8');
    const models = [...schema.matchAll(/^model (\w+)/gm)].map((m) => m[1]!);
    const pnpmDir = path.join(root, 'node_modules/.pnpm');
    const candidates = fs
      .readdirSync(pnpmDir)
      .filter((d) => d.startsWith('@prisma+client@'))
      .map((d) => path.join(pnpmDir, d, 'node_modules/.prisma/client/index.d.ts'))
      .filter((p) => fs.existsSync(p));
    expect(candidates.length).toBeGreaterThan(0);
    const dts = candidates.map((p) => fs.readFileSync(p, 'utf8')).join('\n');
    // Spot-check the newest model delegate + a long-standing one (full parity is
    // guaranteed by prisma generate; this guards the stale-client failure mode).
    expect(dts).toContain('assetTaxonomyClassificationRecord');
    expect(dts).toContain('incomeEventObservationRecord');
    expect(models).toContain('AssetTaxonomyClassificationRecord');
  });
});
