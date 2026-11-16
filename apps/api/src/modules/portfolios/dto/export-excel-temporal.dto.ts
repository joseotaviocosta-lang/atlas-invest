import { z } from 'zod';

export const ExportExcelTemporalQuerySchema = z
  .object({
    fromDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, { message: 'fromDate deve estar no formato AAAA-MM-DD' })
      .optional(),
    toDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, { message: 'toDate deve estar no formato AAAA-MM-DD' })
      .optional(),
  })
  .refine(
    (data) => {
      if (data.fromDate && data.toDate) {
        return data.fromDate <= data.toDate;
      }
      return true;
    },
    {
      message: 'fromDate deve ser menor ou igual a toDate',
      path: ['toDate'],
    },
  );

export type ExportExcelTemporalQuery = z.infer<typeof ExportExcelTemporalQuerySchema>;
