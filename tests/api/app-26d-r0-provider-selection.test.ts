import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  RESEARCHED_CANDIDATES,
  SCORING_WEIGHTS,
  scoreProviderCandidate,
  type ProviderCandidateSpec,
} from '../../scripts/app-26d-r0-score-and-generate-artifacts';

describe('APP-26D-R0 — Provider External Research & Selection', () => {
  it('120. Deterministic weighted scoring sums weights to 1.00 and ranks brapi.dev highest among passing candidates', () => {
    const weightSum = Object.values(SCORING_WEIGHTS).reduce((acc, w) => acc + w, 0);
    expect(Math.round(weightSum * 100)).toBe(100);

    const run1 = RESEARCHED_CANDIDATES.map(scoreProviderCandidate);
    const run2 = RESEARCHED_CANDIDATES.map(scoreProviderCandidate);
    expect(run1).toEqual(run2);

    const passing = run1.filter((c) => c.hardGatePassed).sort((a, b) => b.weightedScore - a.weightedScore);
    expect(passing.length).toBeGreaterThanOrEqual(1);
    expect(passing[0]!.id).toBe('brapi-dev');
    expect(passing[0]!.weightedScore).toBeGreaterThan(75);
  });

  it('121-124. Hard gates fail estimates-only, disallowed licensing, missing recordDate, and flag missing corrections', () => {
    const base = RESEARCHED_CANDIDATES.find((c) => c.id === 'brapi-dev')!;

    // 121: Estimates-only MUST fail hard gate
    const estimatesOnly: ProviderCandidateSpec = { ...base, id: 'est', estimatesOnly: true };
    const estRes = scoreProviderCandidate(estimatesOnly);
    expect(estRes.hardGatePassed).toBe(false);
    expect(estRes.hardGateFailures).toContain('HARD_GATE_FAIL: ESTIMATES_ONLY_NOT_CONFIRMED');

    // 122: CONTACT_REQUIRED / disallowed persistence MUST fail hard gate
    const b3Res = scoreProviderCandidate(RESEARCHED_CANDIDATES.find((c) => c.id === 'b3-official-api')!);
    expect(b3Res.hardGatePassed).toBe(false);
    expect(b3Res.hardGateFailures.some((f) => f.includes('LICENSING_CONTACT_REQUIRED'))).toBe(true);

    // 123: Missing recordDate MUST fail hard gate
    const noRecordDate: ProviderCandidateSpec = { ...base, id: 'no-rec', hasRecordDate: false };
    const noRecRes = scoreProviderCandidate(noRecordDate);
    expect(noRecRes.hardGatePassed).toBe(false);
    expect(noRecRes.hardGateFailures).toContain('HARD_GATE_FAIL: MISSING_RECORD_DATE_FOR_ENTITLEMENT');

    // 124: No correction semantics produces warning
    const noCorr: ProviderCandidateSpec = { ...base, id: 'no-corr', correctionsSupport: 'NONE' };
    expect(scoreProviderCandidate(noCorr).warnings).toContain('NO_CORRECTION_SEMANTICS');
  });

  it('125-127. Selected hybrid strategy artifact, zero Owner DB mutation, and zero authenticated provider calls', () => {
    const decision = JSON.parse(readFileSync('hv-logs/app-26d-r0-provider-selection-decision.json', 'utf8'));
    const owner = JSON.parse(readFileSync('hv-logs/app-26d-r0-owner-db-integrity.json', 'utf8'));
    const sources = JSON.parse(readFileSync('hv-logs/app-26d-r0-research-sources.json', 'utf8'));

    expect(decision.decisionType).toBe('HYBRID_SOURCE_STRATEGY_SELECTED');
    expect(decision.primaryAutomatedProvider).toContain('brapi.dev');
    expect(decision.r1InitialMode).toBe('DRY_RUN_ONLY');
    expect(decision.migration65Recommended).toBe(true);

    expect(sources.authenticatedProviderCalls).toBe(0);
    expect(sources.sources.length).toBeGreaterThanOrEqual(5);

    expect(owner.zeroOwnerDbMutation).toBe(true);
    expect(owner.authenticatedProviderCalls).toBe(0);
    expect(owner.post.transactions).toBe(193);
    expect(owner.post.migrations).toBe(64);
    expect(owner.post.incomeEventRevisions).toBe(291);
    expect(owner.post.fesa4QuantityWithoutSplit).toBe('600');
    expect(owner.post.allClosedMatch).toBe(true);
  });
});
