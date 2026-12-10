import { z } from 'zod';

import { booleanQueryFlagSchema, optionalTrimmedTextSchema } from './common';

export const hospitalDepartmentParamSchema = z.object({
  id: z.string().trim().min(1, 'Hospital ID is required').max(120),
  departmentId: z.string().trim().min(1, 'Department ID is required').max(120),
});

export type HospitalDepartmentParam = z.output<
  typeof hospitalDepartmentParamSchema
>;

export const listDepartmentsQuerySchema = z.object({
  activeOnly: booleanQueryFlagSchema,
  search: z.string().trim().max(120).optional(),
});

export type ListDepartmentsQuery = z.output<typeof listDepartmentsQuerySchema>;

export const createDepartmentSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Department name must be at least 2 characters')
    .max(120),
  code: optionalTrimmedTextSchema(24),
  description: optionalTrimmedTextSchema(500),
  isActive: z.boolean().optional(),
});

export type CreateDepartmentInput = z.output<typeof createDepartmentSchema>;

export const updateDepartmentSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, 'Department name must be at least 2 characters')
      .max(120)
      .optional(),
    code: optionalTrimmedTextSchema(24),
    description: optionalTrimmedTextSchema(500),
    isActive: z.boolean().optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: 'Provide at least one field to update',
  });

export type UpdateDepartmentInput = z.output<typeof updateDepartmentSchema>;
