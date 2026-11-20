import { Controller, Get, Query, Res, StreamableFile } from '@nestjs/common';import { ApiBearerAuth, ApiOperation, ApiQuery, ApiResponse, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import {
  ATLAS_TEMPLATE_CSV_FILE,
  ATLAS_TEMPLATE_XLSX_FILE,
  buildUniversalTemplateCsv,
  buildUniversalTemplateXlsx,
} from '@atlas/import-engine';

/**
 * APP-23D — Atlas universal investment template download.
 *
 * Static contract: no portfolio data, no user data, no network. The file is the
 * same for every investor and is generated from the canonical template module.
 */
@ApiTags('PortfolioImports')
@ApiBearerAuth()
@Controller('api/v1/imports/template')
export class ImportTemplateController {
  @Get()
  @ApiOperation({
    summary: 'Download the Atlas universal investment import template',
    description:
      'Returns the canonical template (XLSX by default, CSV on demand). Manual transport for institutions without a specific importer; it is not a broker export or a backup.',
  })
  @ApiQuery({ name: 'format', required: false, enum: ['xlsx', 'csv'] })
  @ApiResponse({ status: 200, description: 'Template file' })
  async download(
    @Query('format') format: string | undefined,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile> {
    const isCsv = (format ?? 'xlsx').trim().toLowerCase() === 'csv';

    if (isCsv) {
      const content = buildUniversalTemplateCsv();
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${ATLAS_TEMPLATE_CSV_FILE}"`);
      res.setHeader('Cache-Control', 'private, no-store');
      res.setHeader('Pragma', 'no-cache');
      return new StreamableFile(Buffer.from(content, 'utf8'));
    }

    const buffer = await buildUniversalTemplateXlsx();
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    res.setHeader('Content-Disposition', `attachment; filename="${ATLAS_TEMPLATE_XLSX_FILE}"`);
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('Pragma', 'no-cache');
    return new StreamableFile(buffer);
  }
}
