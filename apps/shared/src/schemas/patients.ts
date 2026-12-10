import { z } from 'zod';

import { BLOOD_GROUPS, PATIENT_GENDERS } from '../constants';
import {
  addressInputSchema,
  isoDateSchema,
  optionalTrimmedTextSchema,
} from './common';

export const listPatientsQuerySchema = z.object({
  hospitalId: z.string().trim().min(1).max(120).optional(),
  search: z.string().trim().max(120).optional(),
});

export type ListPatientsQuery = z.output<typeof listPatientsQuerySchema>;

export const listPatientCandidatesQuerySchema = z.object({
  hospitalId: z.string().trim().min(1).max(120).optional(),
});

export type ListPatientCandidatesQuery = z.output<
  typeof listPatientCandidatesQuerySchema
>;

const dateOfBirthSchema = isoDateSchema.refine((value) => {
  const today = new Date().toISOString().slice(0, 10);
  return value <= today;
}, 'Date of birth cannot be in the future');

const basePatientProfileSchema = z.object({
  dateOfBirth: dateOfBirthSchema,
  gender: z.enum(PATIENT_GENDERS),
  bloodGroup: z.enum(BLOOD_GROUPS).nullable().optional(),
  phone: optionalTrimmedTextSchema(32),
  emergencyContactName: optionalTrimmedTextSchema(120),
  emergencyContactPhone: optionalTrimmedTextSchema(32),
  emergencyContactRelation: optionalTrimmedTextSchema(60),
  address: addressInputSchema.nullable().optional(),
});

export const createPatientSchema = basePatientProfileSchema.extend({
  userId: z.string().trim().min(1, 'Select a patient user').max(120),
  mrn: optionalTrimmedTextSchema(64),
});

export type CreatePatientInput = z.output<typeof createPatientSchema>;

export const upsertOwnPatientProfileSchema = basePatientProfileSchema;

export type UpsertOwnPatientProfileInput = z.output<
  typeof upsertOwnPatientProfileSchema
>;

export const updatePatientSchema = basePatientProfileSchema
  .extend({
    mrn: z.string().trim().min(2).max(64).optional(),
  })
  .partial()
  .refine((value) => Object.keys(value).length > 0, {
    message: 'Provide at least one field to update',
  });

export type UpdatePatientInput = z.output<typeof updatePatientSchema>;
