/**
 * Project Atlas — Regulatory Registry Fiscal Seed Service (APP-21C)
 *
 * Idempotently maps verified CVM Open Data and B3 regulatory registry identities
 * into the canonical asset fiscal profiles database table (CANONICAL_INTERNAL).
 *
 * Invariant: Never overrides user manual corrections (USER_ENTERED).
 */

import { PrismaClient } from '@prisma/client';
import {
  FiscalEntityRole,
  sanitizeCnpj,
  isValidCnpj,
} from '@atlas/domain';
import { IAssetFiscalProfileRepository } from '../repositories/asset-fiscal-profile.interface';
import { AssetFiscalProfileRepository } from '../repositories/asset-fiscal-profile.repository';
import { getPrismaClient } from '../client';
import { randomUUID } from 'crypto';

export interface RegulatoryRegistryEntry {
  readonly ticker: string;
  readonly assetType: 'STOCK' | 'FII' | 'BDR';
  readonly legalName: string;
  readonly cnpj: string;
  readonly cvmCode?: string;
  readonly fundIdentifier?: string;
  readonly source: string;
}

export interface FiscalSeedResult {
  readonly totalEvaluated: number;
  readonly matchedAssetsCount: number;
  readonly seededProfilesCount: number;
  readonly skippedUserOverridesCount: number;
  readonly unmatchedTickers: readonly string[];
}

export class RegulatoryFiscalSeedService {
  constructor(
    private readonly prisma: PrismaClient = getPrismaClient(),
    private readonly repo: IAssetFiscalProfileRepository = new AssetFiscalProfileRepository(prisma),
  ) {}

  /**
   * Idempotently seeds canonical fiscal profiles for existing assets that match registry entries.
   */
  async seedFromRegistry(
    registry: Record<string, RegulatoryRegistryEntry>,
  ): Promise<FiscalSeedResult> {
    const entries = Object.values(registry);
    let seededProfilesCount = 0;
    let skippedUserOverridesCount = 0;
    let matchedAssetsCount = 0;
    const unmatchedTickers: string[] = [];

    // Pre-load all assets from database
    const assets = await this.prisma.asset.findMany({
      select: { id: true, ticker: true, type: true },
    });

    const assetMap = new Map<string, { id: string; ticker: string; type: string }>();
    for (const a of assets) {
      assetMap.set(a.ticker.toUpperCase(), a);
    }

    for (const entry of entries) {
      const cleanTicker = entry.ticker.trim().toUpperCase();
      const asset = assetMap.get(cleanTicker);

      if (!asset) {
        unmatchedTickers.push(cleanTicker);
        continue;
      }

      matchedAssetsCount++;

      // Canonical role depends on asset type
      const entityRole: FiscalEntityRole =
        entry.assetType === 'FII' ? 'FUND' : 'ISSUER';

      const cleanCnpj = sanitizeCnpj(entry.cnpj);
      if (!isValidCnpj(cleanCnpj)) {
        continue;
      }

      // Check if user override already exists for this asset and role
      const existing = await this.repo.findByAssetId(asset.id);
      const hasUserOverride = existing.some(
        (i) => i.entityRole === entityRole && i.source === 'USER_ENTERED',
      );

      if (hasUserOverride) {
        skippedUserOverridesCount++;
      }

      // Upsert CANONICAL_INTERNAL profile (global, userId = null)
      await this.repo.upsert({
        id: randomUUID(),
        assetId: asset.id,
        entityRole,
        taxId: cleanCnpj,
        legalName: entry.legalName.trim(),
        source: 'CANONICAL_INTERNAL',
        sourceReference: entry.source || 'CVM_REGULATORY_REGISTRY',
        userId: undefined,
        isConfirmed: true,
      });

      seededProfilesCount++;

      // If STOCK, also upsert PAYING_SOURCE if not already present
      if (entry.assetType === 'STOCK') {
        const hasPayingSourceOverride = existing.some(
          (i) => i.entityRole === 'PAYING_SOURCE' && i.source === 'USER_ENTERED',
        );
        if (hasPayingSourceOverride) {
          skippedUserOverridesCount++;
        }

        await this.repo.upsert({
          id: randomUUID(),
          assetId: asset.id,
          entityRole: 'PAYING_SOURCE',
          taxId: cleanCnpj,
          legalName: entry.legalName.trim(),
          source: 'CANONICAL_INTERNAL',
          sourceReference: entry.source || 'CVM_REGULATORY_REGISTRY',
          userId: undefined,
          isConfirmed: true,
        });
        seededProfilesCount++;
      }
    }

    return {
      totalEvaluated: entries.length,
      matchedAssetsCount,
      seededProfilesCount,
      skippedUserOverridesCount,
      unmatchedTickers,
    };
  }
}
