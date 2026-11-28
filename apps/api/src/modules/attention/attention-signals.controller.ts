import { Controller, Get, HttpCode, HttpStatus, Inject, Param, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { CurrentPrincipal, AuthenticatedPrincipal } from '../../auth';
import { UUIDParamPipe } from '../../common/pipes';
import { AttentionSignalService } from '../../application/attention/attention-signal.service';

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
