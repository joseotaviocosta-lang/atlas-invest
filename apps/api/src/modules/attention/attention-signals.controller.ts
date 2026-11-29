import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Inject, Param, Post, Put, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { CurrentPrincipal, AuthenticatedPrincipal } from '../../auth';
import { UUIDParamPipe, ZodValidationPipe } from '../../common/pipes';
import { AttentionSignalService } from '../../application/attention/attention-signal.service';

const PreferencesSchema = z
  .object({
    scoreChangeEnabled: z.boolean(),
    highlightEnabled: z.boolean(),
    importantNewsEnabled: z.boolean(),
    externalDiscoveryEnabled: z.boolean(),
    watchlistPriorityEnabled: z.boolean(),
    scoreSensitivity: z.enum(['CONSERVATIVE', 'STANDARD', 'SENSITIVE']),
  })
  .strict();

const ListQuerySchema = z
  .object({
    unread: z.enum(['true', 'false']).optional(),
    assetId: z.string().uuid().optional(),
    type: z.string().trim().max(40).optional(),
    limit: z.coerce.number().int().min(1).max(100).optional(),
  })
  .strict();

/**
 * APP-24D — attention signals API (read + interaction state only).
 */
@ApiTags('AttentionSignals')
@ApiBearerAuth()
@Controller('api/v1/attention-signals')
export class AttentionSignalsController {
  constructor(
    @Inject(AttentionSignalService)
    private readonly service: AttentionSignalService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'List attention signals' })
  async list(
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
    @Query() query: Record<string, unknown>,
  ) {
    const parsed = ListQuerySchema.parse(query ?? {});
    const data = await this.service.list({
      userId: principal.userId,
      unread: parsed.unread === 'true',
      assetId: parsed.assetId,
      type: parsed.type,
      limit: parsed.limit,
    });
    return { data };
  }

  @Get('preferences')
  @ApiOperation({ summary: 'Get attention preferences' })
  async getPreferences(@CurrentPrincipal() principal: AuthenticatedPrincipal) {
    const [prefs, mutedAssetIds] = await Promise.all([
      this.service.getPreferences(principal.userId),
      this.service.listMutedAssetIds(principal.userId),
    ]);
    return { data: { ...prefs, mutedAssetIds } };
  }

  @Put('preferences')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Update attention preferences (idempotent)' })
  async updatePreferences(
    @Body(new ZodValidationPipe(PreferencesSchema)) body: z.infer<typeof PreferencesSchema>,
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
  ) {
    return { data: await this.service.updatePreferences(principal.userId, body) };
  }

  @Post('preferences/mute/:assetId')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Mute attention signals for one asset' })
  async mute(
    @Param('assetId', UUIDParamPipe) assetId: string,
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
  ) {
    await this.service.muteAsset(principal.userId, assetId);
    return { data: { assetId, muted: true } };
  }

  @Delete('preferences/mute/:assetId')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Unmute attention signals for one asset' })
  async unmute(
    @Param('assetId', UUIDParamPipe) assetId: string,
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
  ) {
    await this.service.unmuteAsset(principal.userId, assetId);
    return { data: { assetId, muted: false } };
  }

  @Get('count')
  @ApiOperation({ summary: 'Unread attention signal count' })
  async count(@CurrentPrincipal() principal: AuthenticatedPrincipal) {
    return { data: { unread: await this.service.countUnread(principal.userId) } };
  }

  @Post(':id/seen')
  @HttpCode(HttpStatus.OK)
  @ApiParam({ name: 'id', description: 'Signal UUID' })
  @ApiOperation({ summary: 'Mark an attention signal as seen' })
  async markSeen(
    @Param('id', UUIDParamPipe) id: string,
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
  ) {
    await this.service.markSeen(id, principal.userId);
    return { data: { id, seen: true } };
  }

  @Post(':id/dismiss')
  @HttpCode(HttpStatus.OK)
  @ApiParam({ name: 'id', description: 'Signal UUID' })
  @ApiOperation({ summary: 'Dismiss an attention signal (history preserved)' })
  async dismiss(
    @Param('id', UUIDParamPipe) id: string,
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
  ) {
    await this.service.dismiss(id, principal.userId);
    return { data: { id, dismissed: true } };
  }
}
