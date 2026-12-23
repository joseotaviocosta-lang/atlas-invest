import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  evaluateAssistedWriteAuthorization,
  parseAssistedWriteConfig,
  AssistedIncomeCandidatesUseCase,
  type ActualDatabaseIdentity,
  type AssistedWriteConfig,
} from '../../apps/api/src/application/portfolios/assisted-income-candidates.use-case';

/**
 * APP-26D-R2-R1 — G01–G32 security matrix (unit/harness level).
 * Live-integration cases (unknown DB denial, same-name wrong cluster,
 * positive scratch application) are proven against disposable databases
 * via the bundled pilot; see hv-logs/app-26d-r2-r1-* artifacts.
 */
const CLUSTER = '7705050434893272804';
const cfg = (over: Partial<AssistedWriteConfig> = {}): AssistedWriteConfig => ({
  flag: 'true',
  scratchDb: 'atlas_r2_scratch',
  clusterId: CLUSTER,
  ...over,
});
const actual = (over: Partial<ActualDatabaseIdentity> = {}): ActualDatabaseIdentity => ({
  database: 'atlas_r2_scratch',
  clusterId: CLUSTER,
  schema66Present: true,
  ...over,
});
const ev = (c: AssistedWriteConfig, a: ActualDatabaseIdentity | null = actual()) =>
  evaluateAssistedWriteAuthorization(c, a);

describe('R2-R1 G01-G08 configuration', () => {
  it('G01 flag absent -> DENY', () => expect(ev(cfg({ flag: undefined })).allowed).toBe(false));
  it('G02 flag false -> DENY', () => expect(ev(cfg({ flag: 'false' })).allowed).toBe(false));
  it('G03 flag invalid (1/yes/on/truthy) -> DENY', () => {
    for (const v of ['1', 'yes', 'on', 'TRUE', ' true']) {
      expect(ev(cfg({ flag: v })).allowed).toBe(false);
    }
  });
  it('G04 flag true without scratch DB -> DENY', () => {
    const r = ev(cfg({ scratchDb: undefined }));
    expect(r.allowed).toBe(false);
    if (!r.allowed) expect(r.reason).toBe('SCRATCH_TARGET_NOT_CONFIGURED');
  });
  it('G05 scratch DB empty -> DENY', () => expect(ev(cfg({ scratchDb: '' })).allowed).toBe(false));
  it('G06 scratch DB whitespace/invalid -> DENY', () => {
    for (const v of [' atlas_r2_scratch', 'atlas_r2_scratch ', 'atlas-r2-scratch', 'ATLAS_R2_SCRATCH', '*']) {
      expect(ev(cfg({ scratchDb: v })).allowed).toBe(false);
    }
  });
  it('G07 incomplete environment identity (no cluster id) -> DENY', () => {
    const r = ev(cfg({ clusterId: undefined }));
    expect(r.allowed).toBe(false);
    if (!r.allowed) expect(r.reason).toBe('ENVIRONMENT_IDENTITY_UNVERIFIED');
  });
  it('G08 complete explicit config + verified identity -> ALLOW (after real checks)', () => {
    expect(ev(cfg())).toMatchObject({ allowed: true });
  });
});

describe('R2-R1 G09-G16 database identity', () => {
  it('G09 effective atlas_local -> DENY (owner veto)', () => {
    const r = ev(cfg(), actual({ database: 'atlas_local' }));
    expect(r.allowed).toBe(false);
    if (!r.allowed) expect(r.reason).toBe('OWNER_TARGET_FORBIDDEN');
  });
  it('G10 configured scratch = atlas_local -> DENY', () => {
    const r = ev(cfg({ scratchDb: 'atlas_local' }), actual({ database: 'atlas_local' }));
    expect(r.allowed).toBe(false);
    if (!r.allowed) expect(r.reason).toBe('OWNER_TARGET_FORBIDDEN');
  });
  it('G11 effective atlas_totally_unknown_db -> DENY', () => {
    const r = ev(cfg(), actual({ database: 'atlas_totally_unknown_db' }));
    expect(r.allowed).toBe(false);
    if (!r.allowed) expect(r.reason).toBe('DATABASE_IDENTITY_MISMATCH');
  });
  it('G12 effective different from expected scratch -> DENY', () =>
    expect(ev(cfg(), actual({ database: 'atlas_r2_scratch65' })).allowed).toBe(false));
  it('G13 similar name (case/prefix variant) -> DENY', () => {
    expect(ev(cfg(), actual({ database: 'ATLAS_R2_SCRATCH' })).allowed).toBe(false);
    expect(ev(cfg(), actual({ database: 'atlas_r2_scratch2' })).allowed).toBe(false);
  });
  it('G14 prefix/suffix similar -> DENY', () => {
    expect(ev(cfg(), actual({ database: 'xatlas_r2_scratch' })).allowed).toBe(false);
    expect(ev(cfg(), actual({ database: 'atlas_r2_scratch_old' })).allowed).toBe(false);
  });
  it('G15 identity query failure (actual=null) -> DENY', () => {
    const r = evaluateAssistedWriteAuthorization(cfg(), null);
    expect(r.allowed).toBe(false);
    if (!r.allowed) expect(r.reason).toBe('IDENTITY_QUERY_FAILED');
  });
  it('G16 exact atlas_r2_scratch + valid identities -> ALLOW', () =>
    expect(ev(cfg(), actual({ database: 'atlas_r2_scratch' }))).toMatchObject({ allowed: true }));
});

describe('R2-R1 G17-G22 environment/cluster identity', () => {
  it('G17 same-name DB on different cluster -> DENY', () => {
    const r = ev(cfg(), actual({ clusterId: '1111111111111111111' }));
    expect(r.allowed).toBe(false);
    if (!r.allowed) expect(r.reason).toBe('CLUSTER_IDENTITY_MISMATCH');
  });
  it('G18 expected cluster identity absent -> DENY', () =>
    expect(ev(cfg({ clusterId: '' })).allowed).toBe(false));
  it('G19 real cluster divergent -> DENY', () =>
    expect(ev(cfg(), actual({ clusterId: '9999999999999999999' })).allowed).toBe(false));
  it('G20 identity verification failure -> DENY (null actual)', () =>
    expect(evaluateAssistedWriteAuthorization(cfg(), null).allowed).toBe(false));
  it('G21 inconsistent metadata (config cluster malformed) -> DENY', () =>
    expect(ev(cfg({ clusterId: 'not-a-number' })).allowed).toBe(false));
  it('G22 name+cluster+env positively identified -> ALLOW', () =>
    expect(ev(cfg(), actual())).toMatchObject({ allowed: true }));
});

describe('R2-R1 G23-G26 schema compatibility', () => {
  it('G23 schema 65 (66 tables absent) -> DENY write', () => {
    const r = ev(cfg(), actual({ schema66Present: false }));
    expect(r.allowed).toBe(false);
    if (!r.allowed) expect(r.reason).toBe('SCHEMA_INCOMPATIBLE');
  });
  it('G24 incomplete schema -> DENY', () =>
    expect(ev(cfg(), actual({ schema66Present: false })).allowed).toBe(false));
  it('G25 schema verification unavailable (null actual) -> DENY', () =>
    expect(evaluateAssistedWriteAuthorization(cfg(), null).allowed).toBe(false));
  it('G26 schema 66 compatible + all gates -> ALLOW', () =>
    expect(ev(cfg(), actual({ schema66Present: true }))).toMatchObject({ allowed: true }));
});

describe('R2-R1 G27-G32 write boundary (harness)', () => {
  const saved = { ...process.env };
  afterEach(() => { process.env = { ...saved }; });

  function makeUseCase(probe: ActualDatabaseIdentity | Error) {
    const decisionSpy = vi.fn(async () => ({ decision: { id: 'd1' }, created: true }));
    const assisted: any = {
      probeDatabaseIdentity: async () => {
        if (probe instanceof Error) throw probe;
        return probe;
      },
      createDecision: decisionSpy,
      upsertCandidate: vi.fn(async (x: any) => x),
      findApplicationByCandidate: vi.fn(async () => null),
      findApplicationByIdempotencyKey: vi.fn(async () => null),
    };
    const stub: any = {};
    const uc = new AssistedIncomeCandidatesUseCase(
      stub, stub, stub, stub, stub, stub, assisted, stub,
    );
    return { uc, decisionSpy, assisted };
  }
  function setValidEnv() {
    process.env.ATLAS_ASSISTED_INCOME_WRITE = 'true';
    process.env.ATLAS_ASSISTED_WRITE_SCRATCH_DB = 'atlas_r2_scratch';
    process.env.ATLAS_ASSISTED_WRITE_SCRATCH_CLUSTER_ID = CLUSTER;
  }

  it('G27 approve on unauthorized target -> 403, zero decisions', async () => {
    setValidEnv();
    const { uc, decisionSpy } = makeUseCase(actual({ database: 'atlas_totally_unknown_db' }));
    await expect(
      uc.approve({ portfolioId: 'p', userId: 'u', candidateId: 'c', snapshotFingerprint: 'f', idempotencyKey: 'k' }),
    ).rejects.toMatchObject({ status: 403 });
    expect(decisionSpy).not.toHaveBeenCalled();
  });

  it('G28 reject on unauthorized target -> 403, zero decisions', async () => {
    setValidEnv();
    const { uc, decisionSpy } = makeUseCase(actual({ clusterId: '42' }));
    await expect(
      uc.reject({ portfolioId: 'p', userId: 'u', candidateId: 'c', idempotencyKey: 'k' }),
    ).rejects.toMatchObject({ status: 403 });
    expect(decisionSpy).not.toHaveBeenCalled();
  });

  it('G29 apply on unauthorized target -> 403 before any write boundary', async () => {
    setValidEnv();
    const { uc, assisted } = makeUseCase(actual({ schema66Present: false }));
    await expect(
      uc.apply({ portfolioId: 'p', userId: 'u', candidateId: 'c', approvalId: 'a', idempotencyKey: 'k' }),
    ).rejects.toMatchObject({ status: 403 });
    expect(assisted.findApplicationByIdempotencyKey).not.toHaveBeenCalled();
  });

  it('G30/G31 probe failure (exception/closed connection) -> DENY 403', async () => {
    setValidEnv();
    const { uc } = makeUseCase(new Error('connection closed'));
    const auth = await uc.authorizeWrite();
    expect(auth.allowed).toBe(false);
    if (!auth.allowed) expect(auth.reason).toBe('IDENTITY_QUERY_FAILED');
  });

  it('G32 authorized target passes the guard (boundary continues to ownership checks)', async () => {
    setValidEnv();
    const { uc } = makeUseCase(actual());
    const auth = await uc.authorizeWrite();
    expect(auth.allowed).toBe(true);
  });

  it('parseAssistedWriteConfig reads explicit env only (no inference)', () => {
    expect(parseAssistedWriteConfig({})).toEqual({ flag: undefined, scratchDb: undefined, clusterId: undefined });
    expect(parseAssistedWriteConfig({ ATLAS_ASSISTED_INCOME_WRITE: 'true' }).scratchDb).toBeUndefined();
  });
});
