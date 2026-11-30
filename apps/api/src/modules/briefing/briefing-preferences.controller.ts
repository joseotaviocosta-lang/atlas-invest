import { Body, Controller, Get, HttpCode, HttpStatus, Inject, Put } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { CurrentPrincipal, AuthenticatedPrincipal } from '../../auth';
import { ZodValidationPipe } from '../../common/pipes';
import { BriefingPreferencesService } from '../../application/briefing/briefing-preferences.service';

const BriefingPreferencesSchema = z
  .object({
    density: z.enum(['COMPACT', 'STANDARD', 'DETAILED']),
    focus: z.enum(['BALANCED', 'OWNED', 'DISCOVERY']),
    watchlistPriorityEnabled: z.boolean(),
    newsPriority: z.enum(['BALANCED', 'OWNED', 'WATCHLIST']),
    showExternalDiscoveries: z.boolean(),
    showImportantNews: z.boolean(),
    showWatching: z.boolean(),
  })
  .strict();

/**
 * APP-24E-R2 — Today presentation preferences.
 * The subject is always the authenticated principal; the body never carries
 * userId. No financial data or scores are accepted.
 */
@ApiTags('Briefing')
@ApiBearerAuth()
@Controller('api/v1/briefing')
export class BriefingPreferencesController {
  constructor(
    @Inject(BriefingPreferencesService)
    private readonly service: BriefingPreferencesService,
  ) {}

  @Get('preferences')
  @ApiOperation({ summary: 'Get briefing presentation preferences' })
  async getPreferences(@CurrentPrincipal() principal: AuthenticatedPrincipal) {
    return { data: await this.service.get(principal.userId) };
  }

  @Put('preferences')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Update briefing presentation preferences (idempotent)' })
  async updatePreferences(
    @Body(new ZodValidationPipe(BriefingPreferencesSchema))
    body: z.infer<typeof BriefingPreferencesSchema>,
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
  ) {
    return { data: await this.service.update(principal.userId, body) };
  }
}
