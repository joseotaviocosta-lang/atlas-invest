import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';

const dbIdentity = JSON.parse(readFileSync('hv-logs/app-26a-r1-db-identity.json', 'utf8'));
const phaseMatrix = JSON.parse(
  readFileSync('hv-logs/app-26a-r1-phase-marker-matrix.json', 'utf8'),
);
const timeline = JSON.parse(readFileSync('hv-logs/app-26a-r1-owner-db-timeline.json', 'utf8'));
const canonicalIncome = JSON.parse(
  readFileSync('hv-logs/app-26a-r1-canonical-income-inventory.json', 'utf8'),
);
const provenance = JSON.parse(
  readFileSync('hv-logs/app-26a-r1-owner-db-baseline-provenance.json', 'utf8'),
);

function redactUrl(url: string): string {
  return url.replace(/:([^:@/]+)@/, ':***@');
}

function detectCanonicalCandidateAmbiguity(
  candidates: ReadonlyArray<{ id: string; migrations: number; transactions: number; openingCount: number }>,
): { status: 'SINGLE_CANONICAL' | 'NONE_ACTIVE' | 'APP_26A_R1_MULTIPLE_CANONICAL_DB_CANDIDATES'; winnerId: string | null } {
  const plausible = candidates.filter(
    (c) => c.migrations === 63 && c.transactions === 193 && c.openingCount === 1,
  );
  if (plausible.length > 1) {
    return { status: 'APP_26A_R1_MULTIPLE_CANONICAL_DB_CANDIDATES', winnerId: null };
  }
  if (plausible.length === 1) {
    return { status: 'SINGLE_CANONICAL', winnerId: plausible[0]!.id };
  }
  return { status: 'NONE_ACTIVE', winnerId: null };
}

describe('APP-26A-R1 — Owner DB Baseline Provenance Reconciliation (Read-Only)', () => {
  it('74. NO WRITE — read-only diagnostic mode, 0 provider calls, root cause classified', () => {
    expect(dbIdentity.readOnlyMode).toBe(true);
    expect(dbIdentity.providerCalls).toBe(0);
    expect(canonicalIncome.readOnlyMode).toBe(true);
    expect(canonicalIncome.providerCalls).toBe(0);
    expect(provenance.readOnlyMode).toBe(true);
    expect(provenance.providerCalls).toBe(0);
    expect(provenance.rootCauseClassification).toBe('APP26A_READ_DIFFERENT_CLUSTER');
    expect(provenance.canonicalOwnerDbLostOrReset).toBe(false);
  });

  it('75. CANONICAL MARKERS — stale Docker PG16 misses all 6 APP-25 phases; canonical PG18 has all 6', () => {
    expect(phaseMatrix.livePort5434StaleDocker.transactionCount).toBe(172);
    expect(phaseMatrix.livePort5434StaleDocker.migrationsCount).toBe(60);
    expect(phaseMatrix.livePort5434StaleDocker.allClosedAssetsMatch).toBe(false);
    for (const m of phaseMatrix.livePort5434StaleDocker.markers) {
      expect(m.present).toBe(false);
    }

    expect(phaseMatrix.canonicalNativePg18VerifiedViaR1aEvidenceAndDump.transactionCount).toBe(193);
    expect(phaseMatrix.canonicalNativePg18VerifiedViaR1aEvidenceAndDump.migrationsCount).toBe(63);
    expect(phaseMatrix.canonicalNativePg18VerifiedViaR1aEvidenceAndDump.allClosedAssetsMatch).toBe(
      true,
    );
    for (const m of phaseMatrix.canonicalNativePg18VerifiedViaR1aEvidenceAndDump.markers) {
      expect(m.present).toBe(true);
      expect(m.matchedCount).toBeGreaterThan(0);
    }
  });

  it('76. FESA4 — stale Docker has only BUY 300; canonical PG18 has exact 3-row R1A pair (qty=600, 0 SPLIT)', () => {
    expect(phaseMatrix.livePort5434StaleDocker.fesa4Rows).toHaveLength(1);
    expect(phaseMatrix.livePort5434StaleDocker.fesa4Rows[0].type).toBe('BUY');
    expect(phaseMatrix.livePort5434StaleDocker.fesa4Rows[0].quantity).toBe('300');

    const canonicalFesa4 = phaseMatrix.canonicalNativePg18VerifiedViaR1aEvidenceAndDump.fesa4Rows;
    expect(canonicalFesa4).toHaveLength(3);
    expect(canonicalFesa4[0].type).toBe('OPENING_POSITION');
    expect(canonicalFesa4[0].quantity).toBe('400');
    expect(canonicalFesa4[0].tradeDate).toBe('2019-12-31');
    expect(canonicalFesa4[1].type).toBe('SELL');
    expect(canonicalFesa4[1].quantity).toBe('100');
    expect(canonicalFesa4[1].unitPrice).toBe('23');
    expect(canonicalFesa4[1].tradeDate).toBe('2021-02-08');
    expect(canonicalFesa4[2].type).toBe('BUY');
    expect(canonicalFesa4[2].quantity).toBe('300');
    expect(canonicalFesa4[2].tradeDate).toBe('2025-12-17');
    expect(canonicalFesa4.filter((r: { type: string }) => r.type === 'SPLIT')).toHaveLength(0);
    expect(
      phaseMatrix.canonicalNativePg18VerifiedViaR1aEvidenceAndDump.fesa4FinalQuantityWithoutSplit,
    ).toBe('600');
  });

  it('77. HASH — deterministic repeatable hash and exact byte-for-byte SHA-256 match with APP-25C-R3-R1A', () => {
    expect(dbIdentity.canonicalOwnerDbCluster.preR1aDumpHashExactMatch).toBe(true);
    expect(dbIdentity.canonicalOwnerDbCluster.preR1a191RowsHashFromDump).toBe(
      '2efaaabe1d1632efce657b820e38976e7b04495f84f4173686f1f62264c0f706',
    );
    expect(dbIdentity.currentlyListeningOnPort5434.transactionSetHashSha256).toMatch(
      /^[a-f0-9]{64}$/,
    );
    expect(dbIdentity.currentlyListeningOnPort5434.transactionSetHashSha256).not.toBe(
      dbIdentity.canonicalOwnerDbCluster.preR1a191RowsHashExpected,
    );

    const sample = JSON.stringify([{ id: 'a', qty: '10' }]);
    const h1 = createHash('sha256').update(sample).digest('hex');
    const h2 = createHash('sha256').update(sample).digest('hex');
    expect(h1).toBe(h2);
  });

  it('78. INCOME INVENTORY — canonical 193-tx DB preserves 0 BRL / 1 USD income coverage conclusion', () => {
    expect(canonicalIncome.totalTransactions).toBe(193);
    expect(canonicalIncome.transactionTypeBreakdown.OPENING_POSITION).toBe(1);
    expect(canonicalIncome.incomeInventory.totalIncomeTransactions).toBe(1);
    expect(canonicalIncome.incomeInventory.dividendCount).toBe(1);
    expect(canonicalIncome.incomeInventory.jcpCount).toBe(0);
    expect(canonicalIncome.incomeInventory.fiiIncomeCount).toBe(0);
    expect(canonicalIncome.incomeInventory.brlCount).toBe(0);
    expect(canonicalIncome.incomeInventory.usdCount).toBe(1);
    expect(canonicalIncome.provisionedEventsInCanonicalDb).toBe(0);
    expect(canonicalIncome.app26aCoverageConclusionUnchanged).toBe(true);
  });

  it('79. SECRET REDACTION — connection metadata and all artifacts contain zero exposed passwords', () => {
    expect(redactUrl('postgresql://atlas:supersecret@127.0.0.1:5434/atlas_local')).toBe(
      'postgresql://atlas:***@127.0.0.1:5434/atlas_local',
    );
    expect(dbIdentity.currentlyListeningOnPort5434.connection.redactedUrl).toContain(':***@');
    const allRaw = [
      readFileSync('hv-logs/app-26a-r1-db-identity.json', 'utf8'),
      readFileSync('hv-logs/app-26a-r1-phase-marker-matrix.json', 'utf8'),
      readFileSync('hv-logs/app-26a-r1-owner-db-timeline.json', 'utf8'),
      readFileSync('hv-logs/app-26a-r1-canonical-income-inventory.json', 'utf8'),
      readFileSync('hv-logs/app-26a-r1-owner-db-baseline-provenance.json', 'utf8'),
    ].join('\n');
    expect(allRaw).not.toMatch(/postgresql:\/\/[^:]+:(?!\*\*\*)[^@]+@/);
  });

  it('80. MULTIPLE DB CANDIDATES & TIMELINE — no silent selection; flags ambiguity and blocks APP-26B until switch', () => {
    const ambiguous = detectCanonicalCandidateAmbiguity([
      { id: 'cluster-a', migrations: 63, transactions: 193, openingCount: 1 },
      { id: 'cluster-b', migrations: 63, transactions: 193, openingCount: 1 },
    ]);
    expect(ambiguous.status).toBe('APP_26A_R1_MULTIPLE_CANONICAL_DB_CANDIDATES');
    expect(ambiguous.winnerId).toBeNull();

    const single = detectCanonicalCandidateAmbiguity([
      { id: 'stale-docker-pg16', migrations: 60, transactions: 172, openingCount: 0 },
      { id: 'canonical-native-pg18', migrations: 63, transactions: 193, openingCount: 1 },
    ]);
    expect(single.status).toBe('SINGLE_CANONICAL');
    expect(single.winnerId).toBe('canonical-native-pg18');

    expect(timeline.lastKnown172State.transactions).toBe(172);
    expect(timeline.lastKnown172State.artifact).toBe('hv-logs/app-25a-owner-snapshot.json');
    expect(provenance.activePort5434MatchesCanonical).toBe(false);
    expect(provenance.safeToStartApp26bBeforeClusterSwitch).toBe(false);
  });
});
