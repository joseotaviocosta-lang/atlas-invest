import { afterEach, describe, expect, it } from 'vitest';
import { AssistedIncomeCandidatesUseCase } from '../../apps/api/src/application/portfolios/assisted-income-candidates.use-case';

/**
 * APP-26D-R2-HV01 write-gate characterization, UPDATED by APP-26D-R2-R1.
 * Original HV01 version asserted the vulnerable `db !== atlas_local` behavior
 * (preserved in hv-logs/app-26d-r2-r1-blocker-reproduction-before.txt).
 * These cases now assert the positive-identity contract.
 */
const CLUSTER = '7705050434893272804';
function makeUseCase(probeDb: string) {
  const stub = {};
  const assisted = {
    probeDatabaseIdentity: async () => ({
      database: probeDb,
      clusterId: CLUSTER,
      schema66Present: true,
    }),
  };
  return new AssistedIncomeCandidatesUseCase(
    stub as never, stub as never, stub as never, stub as never,
    stub as never, stub as never, assisted as never, stub as never,
  );
}

const saved = { ...process.env };
afterEach(() => {
  process.env = { ...saved };
});

function setScratchEnv() {
  process.env.ATLAS_ASSISTED_INCOME_WRITE = 'true';
  process.env.ATLAS_ASSISTED_WRITE_SCRATCH_DB = 'atlas_r2_scratch';
  process.env.ATLAS_ASSISTED_WRITE_SCRATCH_CLUSTER_ID = CLUSTER;
}

describe('HV01 write gate (post-R1 contract)', () => {
  it('env absent -> disabled', async () => {
    delete process.env.ATLAS_ASSISTED_INCOME_WRITE;
    delete process.env.ATLAS_ASSISTED_WRITE_SCRATCH_DB;
    delete process.env.ATLAS_ASSISTED_WRITE_SCRATCH_CLUSTER_ID;
    expect((await makeUseCase('atlas_r2_scratch').authorizeWrite()).allowed).toBe(false);
  });
  it('env=false -> disabled', async () => {
    process.env.ATLAS_ASSISTED_INCOME_WRITE = 'false';
    expect((await makeUseCase('atlas_r2_scratch').authorizeWrite()).allowed).toBe(false);
  });
  it('env=invalid value -> disabled (fail-closed exact match)', async () => {
    process.env.ATLAS_ASSISTED_INCOME_WRITE = 'banana';
    expect((await makeUseCase('atlas_r2_scratch').authorizeWrite()).allowed).toBe(false);
  });
  it('env=true + Owner DB atlas_local -> disabled', async () => {
    setScratchEnv();
    expect((await makeUseCase('atlas_local').authorizeWrite()).allowed).toBe(false);
  });
  it('env=true + known scratch atlas_r2_scratch + cluster -> enabled', async () => {
    setScratchEnv();
    expect((await makeUseCase('atlas_r2_scratch').authorizeWrite()).allowed).toBe(true);
  });
  it('R1 FIX: env=true + arbitrary unknown DB name -> disabled (positive identity required)', async () => {
    setScratchEnv();
    const auth = await makeUseCase('atlas_totally_unknown_db').authorizeWrite();
    expect(auth.allowed).toBe(false);
    if (!auth.allowed) expect(auth.reason).toBe('DATABASE_IDENTITY_MISMATCH');
  });
});
