import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Post,
  Put,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiResponse, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { AuthenticatedPrincipal, CurrentPrincipal } from '../../auth';
import { UUIDParamPipe, ZodValidationPipe } from '../../common/pipes';
import {
  RadarSavedViewService,
  type CreateRadarSavedViewCommand,
  type UpdateRadarSavedViewCommand,
} from '../../application/radar/radar-saved-view.service';
import {
  savedViewNameSchema,
  savedViewStateSchema,
} from '../../application/radar/radar-saved-view-state';

const CreateRadarSavedViewSchema = z
  .object({
    name: savedViewNameSchema,
    state: savedViewStateSchema,
  })
  .strict();

const UpdateRadarSavedViewSchema = z
  .object({
    name: savedViewNameSchema.optional(),
    state: savedViewStateSchema.optional(),
  })
  .strict()
  .refine((data) => data.name !== undefined || data.state !== undefined, {
    message: 'Informe name e/ou state para atualizar a view.',
  });

/**
 * APP-24B-R4 — saved Radar screener views (per authenticated principal).
 *
 * Restaures are criteria-only shortcuts. The API never accepts userId from the
 * body, never stores results and never triggers provider or financial work.
 * Accessing another user's view resolves as 404 (anti-enumeration).
 */
@ApiTags('RadarViews')
@ApiBearerAuth()
@Controller('api/v1/radar/views')
export class RadarViewsController {
  constructor(
    @Inject(RadarSavedViewService)
    private readonly service: RadarSavedViewService,
  ) {}

  @Get()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'List saved Radar screener views for the authenticated user' })
  @ApiResponse({ status: 200, description: 'Saved views ordered by updated_at DESC, name ASC' })
  @ApiResponse({ status: 401, description: 'Unauthenticated' })
  async list(@CurrentPrincipal() principal: AuthenticatedPrincipal) {
    return { data: await this.service.list(principal.userId) };
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create a saved Radar screener view' })
  @ApiResponse({ status: 201, description: 'Created saved view' })
  @ApiResponse({ status: 400, description: 'Invalid name or screener state' })
  @ApiResponse({ status: 409, description: 'Duplicate name or per-user limit reached' })
  async create(
    @Body(new ZodValidationPipe(CreateRadarSavedViewSchema))
    body: CreateRadarSavedViewCommand,
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
  ) {
    return { data: await this.service.create(principal.userId, body) };
  }

  @Put(':id')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Rename and/or update the state of a saved view (explicit only)' })
  @ApiParam({ name: 'id', description: 'UUID of the saved view' })
  @ApiResponse({ status: 200, description: 'Updated saved view' })
  @ApiResponse({ status: 400, description: 'Invalid name or screener state' })
  @ApiResponse({ status: 404, description: 'Saved view not found for this user' })
  @ApiResponse({ status: 409, description: 'Duplicate name' })
  async update(
    @Param('id', UUIDParamPipe) id: string,
    @Body(new ZodValidationPipe(UpdateRadarSavedViewSchema))
    body: UpdateRadarSavedViewCommand,
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
  ) {
    return { data: await this.service.update(principal.userId, id, body) };
  }

  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Delete a saved view (hard delete; criteria only)' })
  @ApiParam({ name: 'id', description: 'UUID of the saved view' })
  @ApiResponse({ status: 200, description: 'View deleted' })
  @ApiResponse({ status: 404, description: 'Saved view not found for this user' })
  async delete(
    @Param('id', UUIDParamPipe) id: string,
    @CurrentPrincipal() principal: AuthenticatedPrincipal,
  ) {
    return { data: await this.service.delete(principal.userId, id) };
  }
}
