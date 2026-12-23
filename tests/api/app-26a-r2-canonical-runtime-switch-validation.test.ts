import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const preSwitch = JSON.parse(readFileSync('hv-logs/app-26a-r2-pre-switch-runtime.json', 'utf8'));
const postSwitch = JSON.parse(readFileSync('hv-logs/app-26a-r2-post-switch-runtime.json', 'utf8'));
const portOwnership = JSON.parse(
  readFileSync('hv-logs/app-26a-r2-process-port-ownership.json', 'utf8'),
);
const fingerprint = JSON.parse(
  readFileSync('hv-logs/app-26a-r2-canonical-cluster-fingerprint.json', 'utf8'),
);
const ownerIntegrity = JSON.parse(
  readFileSync('hv-logs/app-26a-r2-owner-db-integrity.json', 'utf8'),
);
const incomeRevalidation = JSON.parse(
  readFileSync('hv-logs/app-26a-r2-canonical-income-revalidation.json', 'utf8'),
);

function evaluateCanonicalCluster(input: {
  version: string;
  dataDirectory: string;
  database: string;
  port: number;
}): { isCanonical: boolean; failureCode: string | null } {
  if (!input.version.startsWith('PostgreSQL 18')) {
    return { isCanonical: false, failureCode: 'APP_26A_R2_WRONG_POSTGRES_VERSION' };
  }
  const normDir = input.dataDirectory.replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase();
  if (normDir !== 'c:/users/joseo/appdata/local/atlas/pg_data') {
    return { isCanonical: false, failureCode: 'APP_26A_R2_CANONICAL_DATA_DIRECTORY_MISMATCH' };
  }
  if (input.database !== 'atlas_local' || input.port !== 5434) {
    return { isCanonical: false, failureCode: 'APP_26A_R2_WRONG_CLUSTER_STILL_ACTIVE' };
  }
  return { isCanonical: true, failureCode: null };
}

describe('APP-26A-R2 — Canonical Owner DB Runtime Restoration Validation', () => {
  it('82. WRONG CLUSTER DETECTION — PG16/Docker fails canonical cluster check', () => {
    const stale = evaluateCanonicalCluster({
      version: 'PostgreSQL 16.15 on x86_64-pc-linux-musl',
      dataDirectory: '/var/lib/postgresql/data',
      database: 'atlas_local',
      port: 5434,
    });
    expect(stale.isCanonical).toBe(false);
    expect(stale.failureCode).toBe('APP_26A_R2_WRONG_POSTGRES_VERSION');

    const wrongDir = evaluateCanonicalCluster({
      version: 'PostgreSQL 18.6 on x86_64-windows',
      dataDirectory: 'C:\\Temp\\wrong_pg_data',
      database: 'atlas_local',
      port: 5434,
    });
    expect(wrongDir.isCanonical).toBe(false);
    expect(wrongDir.failureCode).toBe('APP_26A_R2_CANONICAL_DATA_DIRECTORY_MISMATCH');
  });

  it('83. CORRECT CLUSTER DETECTION — live PG18 + canonical data_directory passes & Docker stopped (not deleted)', () => {
    const live = evaluateCanonicalCluster({
      version: fingerprint.postgresqlVersion,
      dataDirectory: fingerprint.dataDirectory,
      database: fingerprint.databaseName,
      port: fingerprint.port,
    });
    expect(live.isCanonical).toBe(true);
    expect(live.failureCode).toBeNull();

    expect(preSwitch.port5434OwnerBeforeSwitch.containerName).toBe('atlas_postgres_dev5434');
    expect(postSwitch.obsoleteDockerDeleted).toBe(false);
    expect(postSwitch.obsoleteDockerContainerState).toContain('Exited (0)');
    expect(portOwnership.isNativePostgres18Owner).toBe(true);
  });

  it('84. BASELINE — 193 transactions, 63 migrations, 1 OPENING_POSITION, FESA4 = 600 (3 rows, 0 SPLIT)', () => {
    expect(fingerprint.transactionCount).toBe(193);
    expect(fingerprint.migrationsCount).toBe(63);
    expect(fingerprint.openingPositionCount).toBe(1);
    expect(fingerprint.fesa4QuantityWithoutSplit).toBe('600');
    expect(fingerprint.fesa4SplitCount).toBe(0);

    expect(ownerIntegrity.fesa4Ledger).toHaveLength(3);
    expect(ownerIntegrity.fesa4Ledger[0].type).toBe('OPENING_POSITION');
    expect(ownerIntegrity.fesa4Ledger[0].quantity).toBe('400');
    expect(ownerIntegrity.fesa4Ledger[0].tradeDate).toBe('2019-12-31');
    expect(ownerIntegrity.fesa4Ledger[1].type).toBe('SELL');
    expect(ownerIntegrity.fesa4Ledger[1].quantity).toBe('100');
    expect(ownerIntegrity.fesa4Ledger[1].unitPrice).toBe('23');
    expect(ownerIntegrity.fesa4Ledger[1].tradeDate).toBe('2021-02-08');
    expect(ownerIntegrity.fesa4Ledger[2].type).toBe('BUY');
    expect(ownerIntegrity.fesa4Ledger[2].quantity).toBe('300');
    expect(ownerIntegrity.fesa4Ledger[2].tradeDate).toBe('2025-12-17');
  });

  it('85. PHASE MARKERS & CLOSED ASSETS — all 6 APP-25 phase markers present and 12/12 closed assets exact', () => {
    expect(ownerIntegrity.allPhaseMarkersPresent).toBe(true);
    expect(ownerIntegrity.phaseMarkers).toHaveLength(6);
    for (const m of ownerIntegrity.phaseMarkers) {
      expect(m.present).toBe(true);
      expect(m.matchedCount).toBeGreaterThan(0);
    }

    expect(ownerIntegrity.allClosedMatch).toBe(true);
    expect(ownerIntegrity.closedAssetsSmoke).toHaveLength(12);
    for (const c of ownerIntegrity.closedAssetsSmoke) {
      expect(c.match).toBe(true);
    }
  });

  it('86. INCOME COVERAGE — canonical PG18 reconfirms 0 BRL / 1 USD (CRM) / 0 provisioned', () => {
    expect(incomeRevalidation.totalTransactions).toBe(193);
    expect(incomeRevalidation.totalIncomeEvents).toBe(1);
    expect(incomeRevalidation.brlIncomeEvents).toBe(0);
    expect(incomeRevalidation.usdIncomeEvents).toBe(1);
    expect(incomeRevalidation.provisionedEvents).toBe(0);
    expect(incomeRevalidation.events[0]).toMatchObject({
      ticker: 'CRM',
      type: 'DIVIDEND',
      tradeDate: '2026-09-10',
      grossAmount: '0.4',
      withholdingTax: '0.12',
      currency: 'USD',
    });
    expect(incomeRevalidation.app26aConclusionsReconfirmed).toEqual({
      insufficientBrlHistory: true,
      noProvisionedData: true,
      optionCArchitectureValid: true,
      app26bDirectionIntact: true,
    });
  });

  it('87. NO WRITE — Owner DB unchanged, exact SHA-256 match with APP-25C-R3-R1A, 0 providers', () => {
    expect(ownerIntegrity.financialWritesExecuted).toBe(0);
    expect(ownerIntegrity.migrationsExecuted).toBe(0);
    expect(ownerIntegrity.restoresExecuted).toBe(0);
    expect(ownerIntegrity.providerCallsExecuted).toBe(0);
    expect(ownerIntegrity.preR1a191RowsHashExactMatch).toBe(true);
    expect(ownerIntegrity.preR1a191RowsHashObserved).toBe(
      '2efaaabe1d1632efce657b820e38976e7b04495f84f4173686f1f62264c0f706',
    );
  });

  it('88. SECRET REDACTION — zero raw credentials in all 6 JSON artifacts', () => {
    const raw = [
      readFileSync('hv-logs/app-26a-r2-pre-switch-runtime.json', 'utf8'),
      readFileSync('hv-logs/app-26a-r2-post-switch-runtime.json', 'utf8'),
      readFileSync('hv-logs/app-26a-r2-process-port-ownership.json', 'utf8'),
      readFileSync('hv-logs/app-26a-r2-canonical-cluster-fingerprint.json', 'utf8'),
      readFileSync('hv-logs/app-26a-r2-owner-db-integrity.json', 'utf8'),
      readFileSync('hv-logs/app-26a-r2-canonical-income-revalidation.json', 'utf8'),
    ].join('\n');
    expect(raw).not.toMatch(/postgresql:\/\/[^:]+:(?!\*\*\*)[^@]+@/);
    expect(postSwitch.canonicalNativeClusterAfterSwitch.redactedUrl).toContain(':***@');
  });
});
