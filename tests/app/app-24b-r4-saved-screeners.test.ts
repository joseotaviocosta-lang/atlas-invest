import { describe, it, expect, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import {
  canonicalScreenerState,
  DEFAULT_SCREENER_STATE,
  findActiveSavedViewId,
  isSavedViewDirty,
  isScreenerActive,
  parseScreenerState,
  savedViewStateToScreenerState,
  screenerStatesEquivalent,
  screenerStateToParams,
  screenerStateToSavedViewState,
  type ScreenerState,
} from '../../apps/atlas-app/src/features/assets/screener-model';
import {
  normalizeSavedViewName,
  savedViewNameSchema,
  savedViewStateSchema,
  SAVED_VIEW_NAME_MAX_LENGTH,
} from '../../apps/api/src/application/radar/radar-saved-view-state';

/**
 * APP-24B-R4 — saved screeners are named criteria shortcuts.
 *
 * These tests prove: canonical serialization, URL reconstruction, active/dirty
 * semantics, name rules and zero provider/network work. No DB or financial
 * surface is touched here.
 */

function state(overrides: Partial<ScreenerState> = {}): ScreenerState {
  return { ...DEFAULT_SCREENER_STATE, ...overrides };
}

const FINANCE_VIEW = state({
  scope: 'UNOWNED',
  sector: 'Finance',
  minMarketScore: 80,
  sort: 'RELATIVE_PRICE_DESC',
});

describe('APP-24B-R4 saved screener views', () => {
  it('saves and reapplies the real current screener state', () => {
    const payload = screenerStateToSavedViewState(FINANCE_VIEW);
    expect(payload).toEqual(FINANCE_VIEW);

    const reapplied = savedViewStateToScreenerState(payload);
    expect(screenerStatesEquivalent(reapplied, FINANCE_VIEW)).toBe(true);
    expect(reapplied.scope).toBe('UNOWNED');
    expect(reapplied.sector).toBe('Finance');
    expect(reapplied.minMarketScore).toBe(80);
    expect(reapplied.sort).toBe('RELATIVE_PRICE_DESC');
  });

  it('persists criteria only — never results, tickers, scores or quotes', () => {
    const payload = screenerStateToSavedViewState(FINANCE_VIEW);
    expect(Object.keys(payload).sort()).toEqual(
      [
        'confidence',
        'freshness',
        'hasPeers',
        'highlightOnly',
        'minMarketScore',
        'query',
        'recentChange',
        'scope',
        'sector',
        'sort',
      ].sort(),
    );
    const serialized = JSON.stringify(payload);
    const forbiddenKeys = Object.keys(payload).filter((key) =>
      /^(ticker|tickers|marketScore|quote|quotes|position|positions|result|results)$/i.test(key),
    );
    expect(forbiddenKeys).toEqual([]);
    expect(
      Object.values(payload).some((value) => value !== null && typeof value === 'object'),
    ).toBe(false);
    expect(serialized).not.toContain('PETR4');
    expect(savedViewStateSchema.safeParse(payload).success).toBe(true);
  });

  it('applies a view to the exact canonical URL and survives refresh', () => {
    const params = screenerStateToParams(canonicalScreenerState(FINANCE_VIEW));
    expect(params.get('scope')).toBe('UNOWNED');
    expect(params.get('sector')).toBe('Finance');
    expect(params.get('minScore')).toBe('80');
    expect(params.get('sort')).toBe('RELATIVE_PRICE_DESC');

    // Simulates a browser refresh: the URL alone reconstructs the state.
    const refreshed = parseScreenerState(new URLSearchParams(params.toString()));
    expect(screenerStatesEquivalent(refreshed, FINANCE_VIEW)).toBe(true);
    expect(refreshed).toEqual(FINANCE_VIEW);
  });

  it('keeps implicit defaults equivalent to explicit canonical defaults', () => {
    const implicit = parseScreenerState(new URLSearchParams(''));
    expect(screenerStatesEquivalent(implicit, DEFAULT_SCREENER_STATE)).toBe(true);
    expect(screenerStateToParams(canonicalScreenerState(implicit)).toString()).toBe('');
    expect(isScreenerActive(implicit)).toBe(false);

    // Saving the default state is allowed by design, even if rarely useful.
    const savedDefault = screenerStateToSavedViewState(implicit);
    expect(savedDefault).toEqual(DEFAULT_SCREENER_STATE);
  });

  it('detects the active view semantically and marks it dirty after a filter change', () => {
    const views = [
      { id: 'view-finance', name: 'Finance >=80', state: FINANCE_VIEW },
      {
        id: 'view-momentum',
        name: 'Momentum externo',
        state: state({ scope: 'UNOWNED', sort: 'MOMENTUM_DESC' }),
      },
    ];

    expect(findActiveSavedViewId(views, FINANCE_VIEW)).toBe('view-finance');
    expect(isSavedViewDirty(views[0], FINANCE_VIEW)).toBe(false);

    const modified = { ...FINANCE_VIEW, sector: 'Utilities' };
    expect(findActiveSavedViewId(views, modified)).toBeNull();
    expect(isSavedViewDirty(views[0], modified)).toBe(true);

    // The saved view itself is immutable in the client projection.
    expect(views[0].state.sector).toBe('Finance');
    expect(views[0].state.minMarketScore).toBe(80);
  });

  it('switches between two views without mutating either one', () => {
    const momentum = state({ scope: 'UNOWNED', sort: 'MOMENTUM_DESC' });
    const views = [
      { id: 'view-finance', name: 'Finance >=80', state: FINANCE_VIEW },
      { id: 'view-momentum', name: 'Momentum externo', state: momentum },
    ];

    const first = screenerStateToParams(savedViewStateToScreenerState(views[0].state));
    const second = screenerStateToParams(savedViewStateToScreenerState(views[1].state));
    expect(first.toString()).not.toBe(second.toString());
    expect(views[0].state).toEqual(FINANCE_VIEW);
    expect(views[1].state).toEqual(momentum);
  });

  it('trims and validates names; uniqueness is case-insensitive by normalization', () => {
    expect(normalizeSavedViewName('  Finance >=80  ')).toBe('finance >=80');
    expect(normalizeSavedViewName('FINANCE >=80')).toBe('finance >=80');
    expect(normalizeSavedViewName('finance >=80')).toBe('finance >=80');

    expect(savedViewNameSchema.safeParse('   ').success).toBe(false);
    expect(savedViewNameSchema.safeParse('x'.repeat(SAVED_VIEW_NAME_MAX_LENGTH + 1)).success).toBe(
      false,
    );
    expect(savedViewNameSchema.parse('  Finance >=80  ')).toBe('Finance >=80');
  });

  it('rejects unsupported screener state instead of repairing it silently', () => {
    expect(savedViewStateSchema.safeParse({ ...FINANCE_VIEW, scope: 'EVERYTHING' }).success).toBe(
      false,
    );
    expect(savedViewStateSchema.safeParse({ ...FINANCE_VIEW, minMarketScore: 101 }).success).toBe(
      false,
    );
    expect(savedViewStateSchema.safeParse({ ...FINANCE_VIEW, unexpected: true }).success).toBe(
      false,
    );
    expect(savedViewStateSchema.safeParse({ ...FINANCE_VIEW, tickers: ['PETR4'] }).success).toBe(
      false,
    );
  });

  it('never calls the provider or any network surface while saving/applying', () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    try {
      const payload = screenerStateToSavedViewState(FINANCE_VIEW);
      const applied = savedViewStateToScreenerState(payload);
      screenerStateToParams(applied);
      findActiveSavedViewId([{ id: 'v', name: 'Finance', state: payload }], applied);
      expect(fetchSpy).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('contains no refresh/provider/financial writes in the saved-views control', () => {
    const source = fs.readFileSync(
      path.join(
        __dirname,
        '../../apps/atlas-app/src/features/assets/components/SavedViewsControl.tsx',
      ),
      'utf8',
    );
    expect(source).not.toMatch(/opportunity-radar\/refresh|market-data\/update|market-ingestion/);
    expect(source).not.toMatch(/apiClient|fetch\(|\/transactions|\/positions|\/valuation/);
    expect(source).toMatch(/onApply/);
  });
});
