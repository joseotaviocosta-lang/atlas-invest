import { Injectable, Inject, NotFoundException, Logger } from '@nestjs/common';
import {
  IAssetFiscalProfileRepository,
  IAssetRepository,
} from '@atlas/database';
import {
  AssetFiscalIdentity,
  FiscalEntityRole,
} from '@atlas/domain';
import {
  ASSET_FISCAL_PROFILE_REPOSITORY,
  ASSET_REPOSITORY,
} from '../../database/tokens';

export interface SaveFiscalOverrideCommand {
  readonly assetId: string;
  readonly entityRole: FiscalEntityRole;
  readonly taxId: string;
  readonly legalName: string;
  readonly userId: string;
  readonly isConfirmed?: boolean;
}

@Injectable()
export class ManageAssetFiscalOverrideUseCase {
  private readonly logger = new Logger(ManageAssetFiscalOverrideUseCase.name);

  constructor(
    @Inject(ASSET_FISCAL_PROFILE_REPOSITORY)
    private readonly fiscalRepo: IAssetFiscalProfileRepository,
    @Inject(ASSET_REPOSITORY)
    private readonly assetRepo: IAssetRepository,
  ) {}

  async saveOverride(command: SaveFiscalOverrideCommand): Promise<AssetFiscalIdentity> {
    const asset = await this.assetRepo.findById(command.assetId);
    if (!asset) {
      throw new NotFoundException(`Asset com id '${command.assetId}' não foi localizado.`);
    }

    const cleanTax = command.taxId.replace(/\D/g, '');
    this.logger.log({
      action: 'SAVE_FISCAL_OVERRIDE',
      assetId: command.assetId,
      entityRole: command.entityRole,
      userId: command.userId,
    });

    return await this.fiscalRepo.upsert({
      assetId: command.assetId,
      entityRole: command.entityRole,
      taxId: cleanTax,
      legalName: command.legalName.trim(),
      source: 'USER_ENTERED',
      userId: command.userId,
      isConfirmed: command.isConfirmed ?? true,
    });
  }

  async revokeOverride(
    assetId: string,
    entityRole: FiscalEntityRole,
    userId: string,
  ): Promise<boolean> {
    const asset = await this.assetRepo.findById(assetId);
    if (!asset) {
      throw new NotFoundException(`Asset com id '${assetId}' não foi localizado.`);
    }

    this.logger.log({
      action: 'REVOKE_FISCAL_OVERRIDE',
      assetId,
      entityRole,
      userId,
    });

    return await this.fiscalRepo.deleteUserOverride(assetId, entityRole, userId);
  }

  async listIdentitiesForAsset(
    assetId: string,
    userId: string,
  ): Promise<AssetFiscalIdentity[]> {
    const asset = await this.assetRepo.findById(assetId);
    if (!asset) {
      throw new NotFoundException(`Asset com id '${assetId}' não foi localizado.`);
    }
    return await this.fiscalRepo.findByAssetId(assetId, { userId });
  }
}
