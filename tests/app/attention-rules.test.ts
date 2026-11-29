import { describe, it, expect } from 'vitest';
import {
  applyWatchlistPriority,
  newsSignalsFor,
  scoreSignalsFor,
  SCORE_CHANGE_THRESHOLD,
} from '../../apps/api/src/application/attention/attention-signal-rules';

const row = (overrides: Record<string, unknown> = {}) => ({
  id: 's1',
  portfolioId: 'p1',
  assetId: 'asset-a',
  analyzedAt: '2026-11-28T12:00:00.000Z',
  score: '70',
  confidence: 'MEDIUM',
  scope: 'OWNED',
  marketScore: '70',
  rankPosition: 1,
  modelVersion: '1.0.0',
  factors: null,
  ...overrides,
});

const item = (overrides: Record<string, unknown> = {}) => ({
  assetId: 'asset-a',
  ticker: 'BBDC4',
  name: 'Bradesco',
  confidence: 'MEDIUM',
  marketScore: 75,
  score: 80,
  ...overrides,
});

const types = (signals: Array<{ type: string }>): string[] => signals.map((s) => s.type);

describe('APP-24D-R1 — pure attention rules', () => {
  it('uses the default threshold of 5', () => {
    expect(SCORE_CHANGE_THRESHOLD).toBe(5);
    expect(types(scoreSignalsFor(item({ marketScore: 74 }) as never, row() as never, '1.0.0'))).not.toContain('RADAR_SCORE_CHANGE');
    expect(types(scoreSignalsFor(item({ marketScore: 75 }) as never, row() as never, '1.0.0'))).toContain('RADAR_SCORE_CHANGE');
  });

  it('honours sensitivity thresholds 3 / 5 / 10', () => {
    expect(types(scoreSignalsFor(item({ marketScore: 73 }) as never, row() as never, '1.0.0', 3))).toContain('RADAR_SCORE_CHANGE');
    expect(types(scoreSignalsFor(item({ marketScore: 74 }) as never, row() as never, '1.0.0', 5))).not.toContain('RADAR_SCORE_CHANGE');
    expect(types(scoreSignalsFor(item({ marketScore: 79 }) as never, row() as never, '1.0.0', 10))).not.toContain('RADAR_SCORE_CHANGE');
    expect(types(scoreSignalsFor(item({ marketScore: 80 }) as never, row() as never, '1.0.0', 10))).toContain('RADAR_SCORE_CHANGE');
  });

  it('uses absolute delta but keeps direction', () => {
    const down = scoreSignalsFor(item({ marketScore: 65 }) as never, row() as never, '1.0.0');
    const signal = down.find((s) => s.type === 'RADAR_SCORE_CHANGE')!;
    expect(signal.delta).toBe(-5);
    expect(signal.title).toContain('caiu');
    expect(signal.severity).toBe('ATTENTION');
  });

  it('does not alert on equal scores and escalates at 10 points', () => {
    expect(types(scoreSignalsFor(item({ marketScore: 70 }) as never, row() as never, '1.0.0'))).not.toContain('RADAR_SCORE_CHANGE');
    const high = scoreSignalsFor(item({ marketScore: 80 }) as never, row() as never, '1.0.0');
    expect(high.find((s) => s.type === 'RADAR_SCORE_CHANGE')!.severity).toBe('HIGH_ATTENTION');
  });

  it('never compares different model versions', () => {
    expect(scoreSignalsFor(item({ marketScore: 90 }) as never, row({ modelVersion: '0.9.0' }) as never, '1.0.0')).toHaveLength(0);
  });

  it('treats a missing previous score as baseline only', () => {
    expect(scoreSignalsFor(item({ marketScore: 90 }) as never, row({ marketScore: null }) as never, '1.0.0')).toHaveLength(0);
    expect(scoreSignalsFor(item({ marketScore: 90 }) as never, undefined, '1.0.0')).toHaveLength(0);
  });

  it('detects highlight enter, leave and no change', () => {
    expect(types(scoreSignalsFor(item({ confidence: 'HIGH' }) as never, row({ confidence: 'MEDIUM' }) as never, '1.0.0'))).toContain('RADAR_ENTERED_HIGHLIGHT');
    expect(types(scoreSignalsFor(item({ confidence: 'MEDIUM' }) as never, row({ confidence: 'HIGH' }) as never, '1.0.0'))).toContain('RADAR_LEFT_HIGHLIGHT');
    expect(types(scoreSignalsFor(item({ confidence: 'HIGH' }) as never, row({ confidence: 'HIGH' }) as never, '1.0.0'))).not.toContain('RADAR_ENTERED_HIGHLIGHT');
  });

  it('emits news only for PRIMARY tickers and one per event', () => {
    const event = { canonicalEventId: 'c1', headline: 'BBDC4 sobe', primaryTickers: ['BBDC4'], assets: ['BBDC4'] };
    const primary = newsSignalsFor(item({ effectiveNewsEvents: [event, event] }) as never);
    expect(primary).toHaveLength(1);
    expect(primary[0]!.canonicalEventId).toBe('c1');
    const unrelated = newsSignalsFor(item({ ticker: 'VALE3', effectiveNewsEvents: [event] }) as never);
    expect(unrelated).toHaveLength(0);
  });

  it('watchlist raises severity without duplicating the fact', () => {
    const rows = [{ assetId: 'asset-a', severity: 'ATTENTION' }, { assetId: 'asset-b', severity: 'ATTENTION' }];
    const bumped = applyWatchlistPriority(rows, new Set(['asset-a']), true);
    expect(bumped).toHaveLength(2);
    expect(bumped[0]!.severity).toBe('HIGH_ATTENTION');
    expect(bumped[1]!.severity).toBe('ATTENTION');
    expect(applyWatchlistPriority(rows, new Set(['asset-a']), false)[0]!.severity).toBe('ATTENTION');
  });
});
