/**
 * Project Atlas — Fiscal Identity Resolution Service (APP-21D)
 *
 * Resolves effective fiscal identities (CNPJ and Legal Name) for financial assets,
 * Bens e Direitos custody, and income paying sources (dividends, JCP, FII distributions).
 *
 * Invariants:
 * 1. Bulk resolution without N+1 queries.
 * 2. Strict tenancy isolation: user overrides belong solely to the active taxSubjectId.
 * 3. Fallback precedence: USER_ENTERED (confirmed) > CANONICAL_INTERNAL > PROVIDER_ENRICHED > null.
 * 4. Zero fake CNPJs: Missing identities resolve to undefined/null with MISSING_FISCAL_IDENTITY warnings.
 * 5. FII income distribution strictly prioritizes PAYING_SOURCE / FUND_ADMINISTRATOR, never FUND.
 */

import { Inject, Injectable, Optional } from '@nestjs/common';
import {
  AssetFiscalIdentity,
  FiscalEntityRole,
  FiscalDataSource,
  ReportingFiscalContext,
  resolveEffectiveIdentityForContext,
  sanitizeCnpj,
  isValidCnpj,
} from '@atlas/domain';
import { IAssetFiscalProfileRepository, IAssetRepository, KNOWN_FII_ADMINISTRATORS } from '@atlas/database';
import { ASSET_FISCAL_PROFILE_REPOSITORY, ASSET_REPOSITORY } from '../../database/tokens';
import { PORTFOLIO_REGULATORY_REGISTRY } from '@atlas/market-data';

export interface ResolvedFiscalIdentityDetail {
  readonly payerId?: string; // 14-digit canonical CNPJ if resolved
  readonly payerName?: string; // Official legal name (Razão Social)
  readonly resolvedRole?: FiscalEntityRole;
  readonly fiscalSource?: FiscalDataSource;
  readonly isConfirmed?: boolean;
  readonly isMissing: boolean;
  readonly warnings: readonly string[];
}

@Injectable()
export class FiscalIdentityResolverService {
  constructor(
    @Inject(ASSET_FISCAL_PROFILE_REPOSITORY)
    private readonly fiscalRepo: IAssetFiscalProfileRepository,
    @Optional()
    @Inject(ASSET_REPOSITORY)
    private readonly assetRepo?: IAssetRepository,
  ) {}

  private async enrichFromRegistryCatalog(
    assetIds: readonly string[],
    profilesByAsset: Map<string, AssetFiscalIdentity[]>,
  ): Promise<void> {
    if (!this.assetRepo || assetIds.length === 0) return;

    const unpopulatedIds = assetIds.filter((id) => (profilesByAsset.get(id) ?? []).length === 0);
    if (unpopulatedIds.length === 0) return;

    const assets = await this.assetRepo.findByIds(unpopulatedIds as never);
    const now = new Date();

    for (const a of assets) {
      const aId = typeof a.id === 'string' ? a.id : ((a.id as { value?: string }).value ?? String(a.id));
      const tickerUpper = a.ticker.trim().toUpperCase();
      const registryEntry = PORTFOLIO_REGULATORY_REGISTRY[tickerUpper];

      if (registryEntry) {
        const cleanCnpj = sanitizeCnpj(registryEntry.cnpj);
        if (isValidCnpj(cleanCnpj)) {
          const list = profilesByAsset.get(aId) ?? [];

          if (registryEntry.assetType === 'FII') {
            list.push(
              new AssetFiscalIdentity({
                id: `cat-${aId}-fund`,
                assetId: aId,
                entityRole: 'FUND',
                taxId: cleanCnpj,
                legalName: registryEntry.legalName.trim(),
                source: 'CANONICAL_INTERNAL',
                sourceReference: registryEntry.source || 'CVM_REGULATORY_REGISTRY',
                isConfirmed: true,
                createdAt: now,
                updatedAt: now,
              }),
            );

            const admin = KNOWN_FII_ADMINISTRATORS[tickerUpper];
            if (admin) {
              const cleanAdminCnpj = sanitizeCnpj(admin.cnpj);
              if (isValidCnpj(cleanAdminCnpj)) {
                list.push(
                  new AssetFiscalIdentity({
                    id: `cat-${aId}-admin`,
                    assetId: aId,
                    entityRole: 'FUND_ADMINISTRATOR',
                    taxId: cleanAdminCnpj,
                    legalName: admin.legalName.trim(),
                    source: 'CANONICAL_INTERNAL',
                    sourceReference: 'FNET_B3_REGULATORY',
                    isConfirmed: true,
                    createdAt: now,
                    updatedAt: now,
                  }),
                );
                list.push(
                  new AssetFiscalIdentity({
                    id: `cat-${aId}-pay`,
                    assetId: aId,
                    entityRole: 'PAYING_SOURCE',
                    taxId: cleanAdminCnpj,
                    legalName: admin.legalName.trim(),
                    source: 'CANONICAL_INTERNAL',
                    sourceReference: 'FNET_B3_REGULATORY',
                    isConfirmed: true,
                    createdAt: now,
                    updatedAt: now,
                  }),
                );
              }
            }
          } else {
            list.push(
              new AssetFiscalIdentity({
                id: `cat-${aId}-issuer`,
                assetId: aId,
                entityRole: 'ISSUER',
                taxId: cleanCnpj,
                legalName: registryEntry.legalName.trim(),
                source: 'CANONICAL_INTERNAL',
                sourceReference: registryEntry.source || 'CVM_REGULATORY_REGISTRY',
                isConfirmed: true,
                createdAt: now,
                updatedAt: now,
              }),
            );
            list.push(
              new AssetFiscalIdentity({
                id: `cat-${aId}-paying`,
                assetId: aId,
                entityRole: 'PAYING_SOURCE',
                taxId: cleanCnpj,
                legalName: registryEntry.legalName.trim(),
                source: 'CANONICAL_INTERNAL',
                sourceReference: registryEntry.source || 'CVM_REGULATORY_REGISTRY',
                isConfirmed: true,
                createdAt: now,
                updatedAt: now,
              }),
            );
          }

          profilesByAsset.set(aId, list);
        }
      }
    }
  }

  /**
   * Bulk-resolves fiscal identities for Bens e Direitos position custody items.
   */
  async resolveForPositions(
    positions: ReadonlyArray<{ readonly assetId: string; readonly assetType?: string }>,
    taxSubjectId: string,
  ): Promise<Map<string, ResolvedFiscalIdentityDetail>> {
    const resultMap = new Map<string, ResolvedFiscalIdentityDetail>();
    if (positions.length === 0) return resultMap;

    const uniqueAssetIds = Array.from(new Set(positions.map((p) => p.assetId)));
    const profiles = await this.fiscalRepo.findByAssetIds(uniqueAssetIds, {
      userId: taxSubjectId,
    });

    const profilesByAsset = new Map<string, AssetFiscalIdentity[]>();
    for (const p of profiles) {
      const list = profilesByAsset.get(p.assetId) ?? [];
      list.push(p);
      profilesByAsset.set(p.assetId, list);
    }

    await this.enrichFromRegistryCatalog(uniqueAssetIds, profilesByAsset);

    await this.enrichFromRegistryCatalog(uniqueAssetIds, profilesByAsset);

    for (const pos of positions) {
      const assetProfiles = profilesByAsset.get(pos.assetId) ?? [];
      const resolution = resolveEffectiveIdentityForContext(
        assetProfiles,
        'BENS_E_DIREITOS',
        pos.assetType,
        taxSubjectId,
      );

      if (resolution.identity) {
        resultMap.set(pos.assetId, {
          payerId: resolution.identity.taxId,
          payerName: resolution.identity.legalName,
          resolvedRole: resolution.resolvedRole,
          fiscalSource: resolution.identity.source,
          isConfirmed: resolution.identity.isConfirmed,
          isMissing: false,
          warnings: [],
        });
      } else {
        resultMap.set(pos.assetId, {
          isMissing: true,
          warnings: ['MISSING_FISCAL_IDENTITY'],
        });
      }
    }

    return resultMap;
  }

  /**
   * Bulk-resolves fiscal identities for income distribution events (DIVIDEND, JCP, FII_INCOME).
   */
  async resolveForIncomeEvents(
    events: ReadonlyArray<{
      readonly assetId: string;
      readonly incomeType: string;
      readonly assetType?: string;
    }>,
    taxSubjectId: string,
  ): Promise<Map<string, ResolvedFiscalIdentityDetail>> {
    const resultMap = new Map<string, ResolvedFiscalIdentityDetail>();
    if (events.length === 0) return resultMap;

    const uniqueAssetIds = Array.from(new Set(events.map((e) => e.assetId)));
    const profiles = await this.fiscalRepo.findByAssetIds(uniqueAssetIds, {
      userId: taxSubjectId,
    });

    const profilesByAsset = new Map<string, AssetFiscalIdentity[]>();
    for (const p of profiles) {
      const list = profilesByAsset.get(p.assetId) ?? [];
      list.push(p);
      profilesByAsset.set(p.assetId, list);
    }

    await this.enrichFromRegistryCatalog(uniqueAssetIds, profilesByAsset);

    for (const evt of events) {
      const key = `${evt.assetId}:${evt.incomeType}`;
      if (resultMap.has(key)) continue;

      const context: ReportingFiscalContext =
        evt.incomeType === 'FII_INCOME'
          ? 'FII_INCOME'
          : evt.incomeType === 'JCP'
            ? 'JCP'
            : 'DIVIDEND';

      const assetProfiles = profilesByAsset.get(evt.assetId) ?? [];
      const resolution = resolveEffectiveIdentityForContext(
        assetProfiles,
        context,
        evt.assetType,
        taxSubjectId,
      );

      if (resolution.identity) {
        resultMap.set(key, {
          payerId: resolution.identity.taxId,
          payerName: resolution.identity.legalName,
          resolvedRole: resolution.resolvedRole,
          fiscalSource: resolution.identity.source,
          isConfirmed: resolution.identity.isConfirmed,
          isMissing: false,
          warnings: [],
        });
      } else {
        resultMap.set(key, {
          isMissing: true,
          warnings: ['MISSING_FISCAL_IDENTITY'],
        });
      }
    }

    return resultMap;
  }
}
