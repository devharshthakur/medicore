import { z } from 'zod';

import { LAB_ORDER_STATUSES } from '../constants';

const optionalRangeValue = z
  .number()
  .min(-1_000_000)
  .max(1_000_000)
  .nullable()
  .optional();

export const createLabTestSchema = z.object({
  name: z.string().trim().min(2).max(160),
  code: z.string().trim().min(1).max(40),
  unit: z.string().trim().min(1).max(40),
  referenceMinMale: optionalRangeValue,
  referenceMaxMale: optionalRangeValue,
  referenceMinFemale: optionalRangeValue,
  referenceMaxFemale: optionalRangeValue,
  priceMinor: z.number().int().min(0).max(100_000_000).default(0),
});

export type CreateLabTestInput = z.output<typeof createLabTestSchema>;

export const updateLabTestSchema = createLabTestSchema.partial().extend({
  isActive: z.boolean().optional(),
});

export type UpdateLabTestInput = z.output<typeof updateLabTestSchema>;

export const listLabTestsQuerySchema = z.object({
  search: z.string().trim().max(120).optional(),
  activeOnly: z
    .union([z.boolean(), z.enum(['true', 'false'])])
    .transform((value) => value === true || value === 'true')
    .optional(),
});

export type ListLabTestsQuery = z.output<typeof listLabTestsQuerySchema>;

export const createLabOrderSchema = z.object({
  items: z
    .array(z.object({ testId: z.string().trim().min(1).max(120) }))
    .min(1)
    .max(30),
});

export type CreateLabOrderInput = z.output<typeof createLabOrderSchema>;

export const submitLabResultSchema = z.object({
  items: z
    .array(
      z.object({
        itemId: z.string().trim().min(1).max(120),
        value: z.number().min(-1_000_000).max(1_000_000).nullable(),
        note: z.string().trim().max(400).nullable().optional(),
      }),
    )
    .min(1)
    .max(30),
});

export type SubmitLabResultInput = z.output<typeof submitLabResultSchema>;

export const rejectLabOrderSchema = z.object({
  note: z.string().trim().min(1).max(1000),
});

export type RejectLabOrderInput = z.output<typeof rejectLabOrderSchema>;

export const listLabOrdersQuerySchema = z.object({
  recordId: z.string().trim().min(1).max(120).optional(),
  patientId: z.string().trim().min(1).max(120).optional(),
  status: z.enum(LAB_ORDER_STATUSES).optional(),
});

export type ListLabOrdersQuery = z.output<typeof listLabOrdersQuerySchema>;
