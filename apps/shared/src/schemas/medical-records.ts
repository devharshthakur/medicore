import { z } from 'zod';

export const createMedicalRecordEntrySchema = z.object({
  content: z
    .string()
    .trim()
    .min(1, 'Note is required')
    .max(10_000, 'Note must be 10000 characters or fewer'),
});

export type CreateMedicalRecordEntryInput = z.output<
  typeof createMedicalRecordEntrySchema
>;
