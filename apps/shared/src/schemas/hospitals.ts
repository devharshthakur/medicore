import { z } from 'zod';

export const timeZoneSchema = z
  .string()
  .trim()
  .min(1)
  .refine((value) => {
    if (/^[+-]/.test(value)) return false;
    try {
      new Intl.DateTimeFormat('en', { timeZone: value });
      return true;
    } catch {
      return false;
    }
  }, 'Enter a valid named time zone');

export const createHospitalSchema = z.object({
  name: z.string().trim().min(2).max(120),
  timeZone: timeZoneSchema,
  slug: z
    .string()
    .trim()
    .min(2)
    .max(80)
    .regex(
      /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
      'Use lowercase letters, numbers, and single hyphens',
    )
    .optional(),
});

export type CreateHospitalInput = z.output<typeof createHospitalSchema>;

export const updateHospitalTimeZoneSchema = z.object({
  timeZone: timeZoneSchema,
});

export type UpdateHospitalTimeZoneInput = z.output<
  typeof updateHospitalTimeZoneSchema
>;
