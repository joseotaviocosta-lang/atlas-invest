import { z } from 'zod';
import { isValidCnpj } from '@atlas/domain';

export const SaveAssetFiscalOverrideBodySchema = z
  .object({
    taxId: z
      .string()
      .trim()
      .refine(
        (val) => isValidCnpj(val),
        {
          message: 'CNPJ inválido de acordo com a validação do Módulo 11 da Receita Federal.',
        },
      ),
    legalName: z
      .string()
      .trim()
      .min(2, { message: 'Razão Social é obrigatória (mínimo de 2 caracteres).' })
      .max(255, { message: 'Razão Social muito longa (máximo de 255 caracteres).' }),
    isConfirmed: z.boolean().optional().default(true),
  })
  .strict();

export type SaveAssetFiscalOverrideBody = z.infer<typeof SaveAssetFiscalOverrideBodySchema>;

export const FiscalEntityRoleParamSchema = z
  .enum([
    'ISSUER',
    'FUND',
    'FUND_ADMINISTRATOR',
    'PAYING_SOURCE',
    'BRAZILIAN_CUSTODIAN',
    'TREASURY_ENTITY',
  ]);

export type FiscalEntityRoleParam = z.infer<typeof FiscalEntityRoleParamSchema>;
