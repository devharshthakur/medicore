import { z } from 'zod';

export const createHospitalSchema = z.object({
  name: z.string().trim().min(2).max(120),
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
