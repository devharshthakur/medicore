import { z } from 'zod';

export const emailFieldSchema = z.email('Enter a valid email address');

export const normalizedEmailSchema = z
  .string()
  .trim()
  .pipe(z.email().max(254))
  .transform((value) => value.toLowerCase());

export const passwordFieldSchema = z
  .string('Password must be at least 8 characters')
  .min(8, 'Password must be at least 8 characters')
  .max(128, 'Password must be at most 128 characters');

export const idParamSchema = z.object({
  id: z.string().trim().min(1, 'Identifier is required').max(120),
});

export type IdParam = z.output<typeof idParamSchema>;
