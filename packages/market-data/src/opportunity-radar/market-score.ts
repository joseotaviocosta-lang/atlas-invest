import type { OpportunityScoreComponents } from './types';

/**
 * APP-24B-R1 — intrinsic market score.
 *
 * Uses only factors that do not depend on the user's portfolio. It is the same
 * normalization the equity scorer applies, minus `portfolioFit`, so an external
 * asset can be ranked without pretending it has a position.
 *
 * Returns null when no market factor is known — never 0 by default.
 */
export function calculateMarketScore(components: OpportunityScoreComponents): number | null {
  const factors: Array<{ score: number | null | undefined; weight: number }> = [
    { score: components.valuation, weight: 0.2 },
    { score: components.momentum, weight: 0.2 },
    { score: components.priceOpportunity, weight: 0.15 },
    { score: components.news, weight: 0.15 },
    { score: components.outlook, weight: 0.1 },
  ];

  let weightedSum = 0;
  let knownWeight = 0;
  for (const factor of factors) {
    if (typeof factor.score === 'number' && Number.isFinite(factor.score)) {
      weightedSum += factor.score * factor.weight;
      knownWeight += factor.weight;
    }
  }
  if (knownWeight === 0) return null;
  return Math.round((weightedSum / knownWeight) * 10) / 10;
}

/** Portfolio fit is only meaningful when a holding exists. */
export interface PortfolioFitSnapshot {
  status: 'AVAILABLE' | 'UNAVAILABLE';
  score: number | null;
  reason: 'NO_POSITION' | null;
}

export function externalPortfolioFit(): PortfolioFitSnapshot {
  return { status: 'UNAVAILABLE', score: null, reason: 'NO_POSITION' };
}
