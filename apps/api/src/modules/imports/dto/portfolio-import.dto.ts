import { z } from 'zod';
import { UUIDSchema } from '@atlas/validation';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

const MAX_CONTENT_CHARS = 10 * 1024 * 1024;

export const PreviewPortfolioImportBodySchema = z.object({
  sourceType: z.enum([
    'GENERIC_CSV',
    'ATLAS_UNIVERSAL_TEMPLATE',
    'B3_NEGOTIATION_XLSX',
    'B3_ANNUAL_REPORT_XLSX',
    'B3_MOVEMENT_XLSX',
    'AVENUE_PDF',
  ]),
  provider: z
    .string()
    .trim()
    .max(100)
    .nullish()
    .transform((val) => val || undefined),
  fileName: z.string().trim().min(1).max(255),
  content: z.string().min(1).max(MAX_CONTENT_CHARS),
  defaultAccountId: UUIDSchema.or(z.literal(''))
    .nullish()
    .transform((val) => val || undefined),
});

export type PreviewPortfolioImportBody = z.infer<typeof PreviewPortfolioImportBodySchema>;

export const ConfirmPortfolioImportBodySchema = PreviewPortfolioImportBodySchema.extend({
  decisions: z
    .array(
      z.object({
        rowNumber: z.number().int().positive(),
        action: z.enum(['import', 'skip']),
        assetId: UUIDSchema.optional(),
        accountId: UUIDSchema.optional(),
        resolution: z
          .object({
            type: z.literal('PRE_BASELINE_NOT_COVERED_BY_SNAPSHOT'),
            reason: z.string().trim().min(1).max(500),
            declaredSettlementDate: z
              .string()
              .regex(/^\d{4}-\d{2}-\d{2}$/)
              .optional(),
          })
          .optional(),
      }),
    )
    .max(2000)
    .default([]),
  runId: UUIDSchema.optional(),
  selectedRowNumber: z.number().int().positive().optional(),
});

export type ConfirmPortfolioImportBody = z.infer<typeof ConfirmPortfolioImportBodySchema>;

export class PreviewPortfolioImportSwaggerDto {
  @ApiProperty({
    enum: [
      'GENERIC_CSV',
      'ATLAS_UNIVERSAL_TEMPLATE',
      'B3_NEGOTIATION_XLSX',
      'B3_ANNUAL_REPORT_XLSX',
      'B3_MOVEMENT_XLSX',
      'AVENUE_PDF',
    ],
    example: 'GENERIC_CSV',
  })
  sourceType!: string;

  @ApiPropertyOptional({ type: String, example: 'XP' })
  provider?: string;

  @ApiProperty({ type: String, example: 'operacoes-2025.csv' })
  fileName!: string;

  @ApiProperty({ type: String, description: 'Raw CSV content as text' })
  content!: string;

  @ApiPropertyOptional({ type: String, description: 'Default custody account UUID' })
  defaultAccountId?: string;
}

export class ConfirmPortfolioImportSwaggerDto extends PreviewPortfolioImportSwaggerDto {
  @ApiProperty({
    type: Array,
    description: 'Per-row decisions; omitted rows keep preview status',
    example: [{ rowNumber: 3, action: 'skip' }],
  })
  decisions!: Array<{
    rowNumber: number;
    action: 'import' | 'skip';
    assetId?: string;
    accountId?: string;
    resolution?: {
      type: 'PRE_BASELINE_NOT_COVERED_BY_SNAPSHOT';
      reason: string;
      declaredSettlementDate?: string;
    };
  }>;

  @ApiPropertyOptional({
    type: String,
    description: 'Operational run opened by preview; links confirmed rows to run history',
  })
  runId?: string;

  @ApiPropertyOptional({
    type: Number,
    description: 'Número da linha selecionada para confirmação unitária (single-event confirmation)',
  })
  selectedRowNumber?: number;
}

export const IntegrationRunListQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(200).default(50),
  cursor: UUIDSchema.optional(),
});

export type IntegrationRunListQuery = z.infer<typeof IntegrationRunListQuerySchema>;

export class IntegrationRunListQuerySwaggerDto {
  @ApiPropertyOptional({ type: Number, description: 'Page size (1-200)', default: 50 })
  limit?: number;

  @ApiPropertyOptional({
    type: String,
    description: 'Opaque cursor (run id of the last seen page)',
  })
  cursor?: string;
}

const ScheduleTimeSchema = z.object({
  cadence: z.enum(['MANUAL_ONLY', 'DAILY', 'WEEKDAYS']),
  hourLocal: z.number().int().min(0).max(23).nullish(),
  minuteLocal: z.number().int().min(0).max(59).nullish(),
  timezone: z.string().trim().min(1).max(100).nullish(),
});

export const CreateIntegrationScheduleBodySchema = ScheduleTimeSchema.extend({
  source: z.string().trim().min(1).max(50),
  enabled: z.boolean().default(false),
}).strict();

export type CreateIntegrationScheduleBody = z.infer<typeof CreateIntegrationScheduleBodySchema>;

export const UpdateIntegrationScheduleBodySchema = ScheduleTimeSchema.partial()
  .extend({
    enabled: z.boolean().optional(),
  })
  .strict()
  .refine((body) => Object.keys(body).length > 0, { message: 'Nenhuma alteração informada' });

export type UpdateIntegrationScheduleBody = z.infer<typeof UpdateIntegrationScheduleBodySchema>;

export class CreateIntegrationScheduleSwaggerDto {
  @ApiProperty({ type: String, enum: ['B3'], example: 'B3' })
  source!: string;

  @ApiProperty({ type: String, enum: ['MANUAL_ONLY', 'DAILY', 'WEEKDAYS'], example: 'DAILY' })
  cadence!: string;

  @ApiPropertyOptional({ type: Number, example: 8 })
  hourLocal?: number;

  @ApiPropertyOptional({ type: Number, example: 0 })
  minuteLocal?: number;

  @ApiPropertyOptional({ type: String, example: 'America/Sao_Paulo' })
  timezone?: string;

  @ApiPropertyOptional({ type: Boolean, default: false })
  enabled?: boolean;
}

export class UpdateIntegrationScheduleSwaggerDto {
  @ApiPropertyOptional({ type: String, enum: ['MANUAL_ONLY', 'DAILY', 'WEEKDAYS'] })
  cadence?: string;

  @ApiPropertyOptional({ type: Number })
  hourLocal?: number;

  @ApiPropertyOptional({ type: Number })
  minuteLocal?: number;

  @ApiPropertyOptional({ type: String })
  timezone?: string;

  @ApiPropertyOptional({ type: Boolean })
  enabled?: boolean;
}
