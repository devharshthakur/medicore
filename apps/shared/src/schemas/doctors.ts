import { z } from 'zod';

import { optionalTrimmedTextSchema } from './common';

const TIME_OF_DAY_PATTERN = /^(?:[01]\d|2[0-3]):[0-5]\d$/;

export const timeOfDaySchema = z
  .string()
  .trim()
  .regex(TIME_OF_DAY_PATTERN, 'Use 24-hour HH:MM format');

export const listDoctorsQuerySchema = z.object({
  hospitalId: z.string().trim().min(1).max(120).optional(),
  departmentId: z.string().trim().min(1).max(120).optional(),
  specialisation: z.string().trim().min(1).max(120).optional(),
  search: z.string().trim().max(120).optional(),
});

export type ListDoctorsQuery = z.output<typeof listDoctorsQuerySchema>;

export const listDoctorCandidatesQuerySchema = z.object({
  hospitalId: z.string().trim().min(1).max(120).optional(),
});

export type ListDoctorCandidatesQuery = z.output<
  typeof listDoctorCandidatesQuerySchema
>;

const departmentIdsSchema = z
  .array(z.string().trim().min(1).max(120))
  .min(1, 'Assign at least one department')
  .max(20)
  .transform((ids) => [...new Set(ids)]);

export const createDoctorSchema = z
  .object({
    userId: z.string().trim().min(1, 'Select a doctor user').max(120),
    specialisation: z
      .string()
      .trim()
      .min(2, 'Specialisation must be at least 2 characters')
      .max(120),
    licenseNumber: z
      .string()
      .trim()
      .min(2, 'License number must be at least 2 characters')
      .max(80),
    qualification: optionalTrimmedTextSchema(160),
    experienceYears: z.number().int().min(0).max(80).nullable().optional(),
    consultationFeeCents: z.number().int().min(0).max(100_000_000).default(0),
    phone: optionalTrimmedTextSchema(32),
    bio: optionalTrimmedTextSchema(1000),
    departmentIds: departmentIdsSchema,
    primaryDepartmentId: z
      .string()
      .trim()
      .min(1)
      .max(120)
      .nullable()
      .optional(),
  })
  .refine(
    (value) =>
      !value.primaryDepartmentId ||
      value.departmentIds.includes(value.primaryDepartmentId),
    {
      path: ['primaryDepartmentId'],
      message: 'Primary department must be one of the assigned departments',
    },
  );

export type CreateDoctorInput = z.output<typeof createDoctorSchema>;

export const updateDoctorSchema = z
  .object({
    specialisation: z
      .string()
      .trim()
      .min(2, 'Specialisation must be at least 2 characters')
      .max(120)
      .optional(),
    licenseNumber: z
      .string()
      .trim()
      .min(2, 'License number must be at least 2 characters')
      .max(80)
      .optional(),
    qualification: optionalTrimmedTextSchema(160),
    experienceYears: z.number().int().min(0).max(80).nullable().optional(),
    consultationFeeCents: z.number().int().min(0).max(100_000_000).optional(),
    phone: optionalTrimmedTextSchema(32),
    bio: optionalTrimmedTextSchema(1000),
    departmentIds: departmentIdsSchema.optional(),
    primaryDepartmentId: z
      .string()
      .trim()
      .min(1)
      .max(120)
      .nullable()
      .optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: 'Provide at least one field to update',
  })
  .refine(
    (value) =>
      !value.primaryDepartmentId ||
      !value.departmentIds ||
      value.departmentIds.includes(value.primaryDepartmentId),
    {
      path: ['primaryDepartmentId'],
      message: 'Primary department must be one of the assigned departments',
    },
  );

export type UpdateDoctorInput = z.output<typeof updateDoctorSchema>;

export const doctorAvailabilityRuleInputSchema = z
  .object({
    departmentId: z.string().trim().min(1, 'Department is required').max(120),
    dayOfWeek: z.number().int().min(0).max(6),
    startTime: timeOfDaySchema,
    endTime: timeOfDaySchema,
    slotDurationMinutes: z.number().int().min(10).max(120).default(30),
    isActive: z.boolean().default(true),
  })
  .refine((value) => value.startTime < value.endTime, {
    path: ['endTime'],
    message: 'End time must be after start time',
  });

export type DoctorAvailabilityRuleInput = z.output<
  typeof doctorAvailabilityRuleInputSchema
>;

export const replaceDoctorAvailabilitySchema = z.object({
  rules: z.array(doctorAvailabilityRuleInputSchema).max(70),
});

export type ReplaceDoctorAvailabilityInput = z.output<
  typeof replaceDoctorAvailabilitySchema
>;
