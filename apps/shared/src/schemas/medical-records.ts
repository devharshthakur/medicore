import { z } from 'zod';

import { isoDateSchema } from './common';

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

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((value) => (value.length === 0 ? null : value))
    .nullable()
    .optional();

const optionalStringList = (maxItems: number, maxLength: number) =>
  z
    .array(z.string().trim().min(1).max(maxLength))
    .max(maxItems)
    .nullable()
    .optional();

export const familyHistorySchema = z.object({
  diabetes: z.boolean(),
  hypertension: z.boolean(),
  cancer: z.boolean(),
  cardiac: z.boolean(),
});

export type FamilyHistoryInput = z.output<typeof familyHistorySchema>;

export const vaccinationSchema = z.object({
  date: isoDateSchema,
  vaccineName: z.string().trim().min(1).max(160),
  batchNumber: z.string().trim().min(1).max(80),
  nextDueDate: isoDateSchema.nullable().optional(),
});

export type VaccinationInput = z.output<typeof vaccinationSchema>;

export const updateMedicalRecordClinicalSchema = z.object({
  chiefComplaint: optionalText(2000),
  systolicBp: z.number().int().min(40).max(300).nullable().optional(),
  diastolicBp: z.number().int().min(20).max(200).nullable().optional(),
  pulse: z.number().int().min(1).max(300).nullable().optional(),
  temperatureC: z.number().min(25).max(45).nullable().optional(),
  spo2: z.number().int().min(0).max(100).nullable().optional(),
  heightCm: z.number().int().min(30).max(300).nullable().optional(),
  weightKg: z.number().min(0.1).max(500).nullable().optional(),
  diagnosisCode: z
    .string()
    .trim()
    .max(20)
    .regex(/^[A-Za-z][0-9][0-9A-Za-z.]*$/, 'Enter a valid ICD-10 code')
    .transform((value) => value.toUpperCase())
    .nullable()
    .optional(),
  diagnosis: optionalText(2000),
  treatmentPlan: optionalText(4000),
  allergies: optionalStringList(20, 200),
  adverseReactions: optionalStringList(20, 200),
  medicationHistory: optionalStringList(30, 200),
  familyHistory: familyHistorySchema.nullable().optional(),
  vaccinations: z.array(vaccinationSchema).max(30).nullable().optional(),
});

export type UpdateMedicalRecordClinicalInput = z.output<
  typeof updateMedicalRecordClinicalSchema
>;

export const recordAttachmentParamSchema = z.object({
  id: z.string().trim().min(1, 'Identifier is required').max(120),
  attachmentId: z.string().trim().min(1, 'Identifier is required').max(120),
});

export type RecordAttachmentParam = z.output<
  typeof recordAttachmentParamSchema
>;
