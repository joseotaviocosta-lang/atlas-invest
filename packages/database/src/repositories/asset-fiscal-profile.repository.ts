/**
 * Project Atlas — Asset Fiscal Profile Repository Implementation (APP-21C)
 */

import { PrismaClient } from '@prisma/client';
import {
  AssetFiscalIdentity,
  FiscalEntityRole,
  FiscalDataSource,
  sanitizeCnpj,
} from '@atlas/domain';
import {
  IAssetFiscalProfileRepository,
  UpsertFiscalIdentityInput,
} from './asset-fiscal-profile.interface';
import { getPrismaClient } from '../client';
import { randomUUID } from 'crypto';

interface PrismaFiscalProfileRow {
  id: string;
  assetId: string;
  entityRole: string;
  taxId: string;
  legalName: string;
  source: string;
  sourceReference: string | null;
  userId: string | null;
  isConfirmed: boolean;
  createdAt: Date;
  updatedAt: Date;
}

function mapRowToDomain(row: PrismaFiscalProfileRow): AssetFiscalIdentity {
  return new AssetFiscalIdentity({
    id: row.id,
    assetId: row.assetId,
    entityRole: row.entityRole as FiscalEntityRole,
    taxId: row.taxId,
    legalName: row.legalName,
    source: row.source as FiscalDataSource,
    sourceReference: row.sourceReference ?? undefined,
    userId: row.userId ?? undefined,
    isConfirmed: row.isConfirmed,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  });
}

export class AssetFiscalProfileRepository implements IAssetFiscalProfileRepository {
  constructor(private readonly prisma: PrismaClient = getPrismaClient()) {}

  async findById(id: string): Promise<AssetFiscalIdentity | null> {
    const row = await this.prisma.assetFiscalProfileRecord.findUnique({
      where: { id },
    });
    return row ? mapRowToDomain(row) : null;
  }

  async findByAssetId(
    assetId: string,
    options?: { readonly userId?: string },
  ): Promise<AssetFiscalIdentity[]> {
    const where: { assetId: string; OR?: Array<{ userId: string | null }> } = {
      assetId,
    };
    if (options?.userId) {
      where.OR = [{ userId: null }, { userId: options.userId }];
    } else {
      where.OR = [{ userId: null }];
    }

    const rows = await this.prisma.assetFiscalProfileRecord.findMany({
      where,
      orderBy: [{ entityRole: 'asc' }, { createdAt: 'asc' }],
    });
    return rows.map(mapRowToDomain);
  }

  async findByAssetIds(
    assetIds: readonly string[],
    options?: { readonly userId?: string },
  ): Promise<AssetFiscalIdentity[]> {
    if (assetIds.length === 0) return [];

    const where: { assetId: { in: string[] }; OR?: Array<{ userId: string | null }> } = {
      assetId: { in: [...assetIds] },
    };
    if (options?.userId) {
      where.OR = [{ userId: null }, { userId: options.userId }];
    } else {
      where.OR = [{ userId: null }];
    }

    const rows = await this.prisma.assetFiscalProfileRecord.findMany({
      where,
      orderBy: [{ assetId: 'asc' }, { entityRole: 'asc' }],
    });
    return rows.map(mapRowToDomain);
  }

  async findByTaxId(taxId: string): Promise<AssetFiscalIdentity[]> {
    const clean = sanitizeCnpj(taxId);
    const rows = await this.prisma.assetFiscalProfileRecord.findMany({
      where: { taxId: clean },
    });
    return rows.map(mapRowToDomain);
  }

  async upsert(input: UpsertFiscalIdentityInput): Promise<AssetFiscalIdentity> {
    const cleanTaxId = sanitizeCnpj(input.taxId);
    const userIdVal = input.userId ?? null;

    // Use findFirst since userId can be null in composite uniqueness
    const existing = await this.prisma.assetFiscalProfileRecord.findFirst({
      where: {
        assetId: input.assetId,
        entityRole: input.entityRole,
        source: input.source,
        userId: userIdVal,
      },
    });

    if (existing) {
      const updated = await this.prisma.assetFiscalProfileRecord.update({
        where: { id: existing.id },
        data: {
          taxId: cleanTaxId,
          legalName: input.legalName.trim(),
          sourceReference: input.sourceReference?.trim() ?? null,
          isConfirmed: input.isConfirmed ?? true,
        },
      });
      return mapRowToDomain(updated);
    }

    const created = await this.prisma.assetFiscalProfileRecord.create({
      data: {
        id: input.id ?? randomUUID(),
        assetId: input.assetId,
        entityRole: input.entityRole,
        taxId: cleanTaxId,
        legalName: input.legalName.trim(),
        source: input.source,
        sourceReference: input.sourceReference?.trim() ?? null,
        userId: userIdVal,
        isConfirmed: input.isConfirmed ?? true,
      },
    });

    return mapRowToDomain(created);
  }

  async upsertBatch(
    inputs: readonly UpsertFiscalIdentityInput[],
  ): Promise<AssetFiscalIdentity[]> {
    const results: AssetFiscalIdentity[] = [];
    for (const inp of inputs) {
      results.push(await this.upsert(inp));
    }
    return results;
  }

  async deleteUserOverride(
    assetId: string,
    entityRole: FiscalEntityRole,
    userId: string,
  ): Promise<boolean> {
    const res = await this.prisma.assetFiscalProfileRecord.deleteMany({
      where: {
        assetId,
        entityRole,
        source: 'USER_ENTERED',
        userId,
      },
    });
    return res.count > 0;
  }
}
