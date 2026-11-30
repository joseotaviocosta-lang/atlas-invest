import { describe, it, expect, vi } from 'vitest';
import {
  applyScreenerPreset,
  DEFAULT_SCREENER_STATE,
  getActivePresetIds,
  isPresetActive,
  isScreenerActive,
  parseScreenerState,
  screenerStateToParams,
  type ScreenerState,
} from '../../apps/atlas-app/src/features/assets/screener-model';

/**
 * APP-24B-R3-HOTFIX-01 — preset active-state synchronization.
 *
 * An advanced filter refines a preset; it must not make the chip look
 * disabled while its essential criterion is still active. The checks below
 * are pure state checks and never touch the provider or financial state.
 */

function state(overrides: Partial<ScreenerState> = {}): ScreenerState {
  return { ...DEFAULT_SCREENER_STATE, ...overrides };
}

describe('APP-24B-R3 preset active-state synchronization', () => {
  it('keeps Fora da carteira active with an added sector filter', () => {
    const current = state({ scope: 'UNOWNED', sector: 'Finance' });
    expect(isPresetActive('EXTERNAL', current)).toBe(true);
    expect(getActivePresetIds(current)).toContain('EXTERNAL');
  });

  it('keeps Fora da carteira active with an added minimum score', () => {
    const current = state({ scope: 'UNOWNED', minMarketScore: 80 });
    expect(isPresetActive('EXTERNAL', current)).toBe(true);
  });

  it('keeps Fora da carteira active with multiple advanced filters', () => {
    const current = state({
      scope: 'UNOWNED',
      sector: 'Finance',
      minMarketScore: 80,
      confidence: 'LOW',
    });
    expect(isPresetActive('EXTERNAL', current)).toBe(true);
    expect(getActivePresetIds(current)).toEqual(expect.arrayContaining(['EXTERNAL']));
  });

  it('keeps Acompanhando active with compatible advanced filters', () => {
    const current = state({ scope: 'WATCHING', sector: 'Finance', minMarketScore: 50 });
    expect(isPresetActive('WATCHING', current)).toBe(true);
    expect(isPresetActive('EXTERNAL', current)).toBe(false);
  });

  it('keeps Momentum active with an added sector filter', () => {
    const current = state({ sort: 'MOMENTUM_DESC', sector: 'Finance' });
    expect(isPresetActive('MOMENTUM', current)).toBe(true);
    expect(isPresetActive('TOP_SCORE', current)).toBe(false);
  });

  it('allows Momentum and Fora da carteira active at the same time', () => {
    const current = state({ scope: 'UNOWNED', sort: 'MOMENTUM_DESC' });
    expect(isPresetActive('MOMENTUM', current)).toBe(true);
    expect(isPresetActive('EXTERNAL', current)).toBe(true);
    expect(isPresetActive('TOP_SCORE', current)).toBe(false);
    expect(isPresetActive('WATCHING', current)).toBe(false);
  });

  it('keeps Maior score active with advanced filters', () => {
    const current = state({
      sort: 'MARKET_SCORE_DESC',
      sector: 'Finance',
      minMarketScore: 80,
      freshness: 'FRESH',
    });
    expect(isPresetActive('TOP_SCORE', current)).toBe(true);
    expect(isPresetActive('MOMENTUM', current)).toBe(false);
  });

  it('keeps Mudanças recentes active by its essential recent criterion', () => {
    expect(isPresetActive('RECENT_CHANGE', state({ recentChange: 'UP' }))).toBe(true);
    expect(isPresetActive('RECENT_CHANGE', state({ recentChange: 'INSUFFICIENT' }))).toBe(true);
    expect(isPresetActive('RECENT_CHANGE', state({ sort: 'RECENT_CHANGE_DESC' }))).toBe(true);
    expect(isPresetActive('RECENT_CHANGE', state({ recentChange: 'ALL' }))).toBe(false);
  });

  it('returns only the default Maior score chip after reset', () => {
    const reset = applyScreenerPreset('TOP_SCORE');
    expect(reset).toEqual(DEFAULT_SCREENER_STATE);
    expect(getActivePresetIds(reset)).toEqual(['TOP_SCORE']);
    expect(isScreenerActive(reset)).toBe(false);
    expect(screenerStateToParams(reset).toString()).toBe('');
  });

  it('rehydrates the URL and keeps the semantic chip active', () => {
    const current = parseScreenerState(
      new URLSearchParams('scope=UNOWNED&sector=Finance&minScore=80'),
    );
    expect(current.scope).toBe('UNOWNED');
    expect(current.sector).toBe('Finance');
    expect(current.minMarketScore).toBe(80);
    expect(isPresetActive('EXTERNAL', current)).toBe(true);
    expect(isPresetActive('TOP_SCORE', current)).toBe(true);
  });

  it('rehydrates Momentum from a URL with an advanced sector filter', () => {
    const current = parseScreenerState(new URLSearchParams('sort=MOMENTUM_DESC&sector=Finance'));
    expect(current.sort).toBe('MOMENTUM_DESC');
    expect(current.sector).toBe('Finance');
    expect(isPresetActive('MOMENTUM', current)).toBe(true);
    expect(isPresetActive('EXTERNAL', current)).toBe(false);
  });

  it('does not call the provider from active-state evaluation', () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    try {
      const current = state({ scope: 'UNOWNED', sort: 'MOMENTUM_DESC', sector: 'Finance' });
      getActivePresetIds(current);
      isPresetActive('EXTERNAL', current);
      expect(fetchSpy).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
