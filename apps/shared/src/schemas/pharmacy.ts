import { z } from 'zod';

import { PRESCRIPTION_FORMS, PRESCRIPTION_FREQUENCIES } from '../constants';
import { isoDateSchema, optionalTrimmedTextSchema } from './common';

export const createMedicineSchema = z.object({
  name: z.string().trim().min(2).max(160),
  genericName: optionalTrimmedTextSchema(160),
  form: z.enum(PRESCRIPTION_FORMS),
  unit: z.string().trim().min(1).max(40).default('piece'),
  reorderLevel: z.number().int().min(0).max(1_000_000).default(10),
});

export type CreateMedicineInput = z.output<typeof createMedicineSchema>;

export const updateMedicineSchema = z.object({
  name: z.string().trim().min(2).max(160).optional(),
  genericName: optionalTrimmedTextSchema(160),
  form: z.enum(PRESCRIPTION_FORMS).optional(),
  unit: z.string().trim().min(1).max(40).optional(),
  reorderLevel: z.number().int().min(0).max(1_000_000).optional(),
  isActive: z.boolean().optional(),
});

export type UpdateMedicineInput = z.output<typeof updateMedicineSchema>;

export const createMedicineBatchSchema = z.object({
  batchNumber: z.string().trim().min(1).max(80),
  manufactureDate: isoDateSchema,
  expiryDate: isoDateSchema,
  quantity: z.number().int().min(0).max(10_000_000),
  unitCostMinor: z.number().int().min(0).max(100_000_000).default(0),
  mrpMinor: z.number().int().min(0).max(100_000_000).default(0),
});

export type CreateMedicineBatchInput = z.output<
  typeof createMedicineBatchSchema
>;

export const listMedicinesQuerySchema = z.object({
  search: z.string().trim().max(120).optional(),
  activeOnly: z
    .union([z.boolean(), z.enum(['true', 'false'])])
    .transform((value) => value === true || value === 'true')
    .optional(),
});

export type ListMedicinesQuery = z.output<typeof listMedicinesQuerySchema>;

export const prescriptionItemInputSchema = z.object({
  medicineId: z.string().trim().min(1).max(120),
  dosage: z.string().trim().min(1).max(80),
  frequency: z.enum(PRESCRIPTION_FREQUENCIES),
  durationDays: z.number().int().min(1).max(3650),
  instructions: optionalTrimmedTextSchema(400),
  quantity: z.number().int().min(1).max(100_000),
});

export type PrescriptionItemInput = z.output<
  typeof prescriptionItemInputSchema
>;

export const createPrescriptionSchema = z.object({
  items: z.array(prescriptionItemInputSchema).min(1).max(30),
});

export type CreatePrescriptionInput = z.output<typeof createPrescriptionSchema>;

export const listPrescriptionsQuerySchema = z.object({
  recordId: z.string().trim().min(1).max(120).optional(),
  patientId: z.string().trim().min(1).max(120).optional(),
  status: z.enum(['issued', 'verified', 'dispensed', 'cancelled']).optional(),
});

export type ListPrescriptionsQuery = z.output<
  typeof listPrescriptionsQuerySchema
>;
