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

export function optionalTrimmedTextSchema(max: number) {
  return z
    .string()
    .trim()
    .max(max)
    .transform((value) => (value.length === 0 ? null : value))
    .nullable()
    .optional();
}

export const booleanQueryFlagSchema = z
  .union([z.boolean(), z.enum(['true', 'false'])])
  .transform((value) => value === true || value === 'true')
  .optional();

const ISO_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

export const isoDateSchema = z
  .string()
  .trim()
  .regex(ISO_DATE_PATTERN, 'Use YYYY-MM-DD format')
  .refine((value) => {
    const match = ISO_DATE_PATTERN.exec(value);
    if (!match) {
      return false;
    }

    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    const parsed = new Date(Date.UTC(year, month - 1, day));

    return (
      parsed.getUTCFullYear() === year &&
      parsed.getUTCMonth() === month - 1 &&
      parsed.getUTCDate() === day
    );
  }, 'Enter a valid calendar date');

export const addressInputSchema = z.object({
  line1: z.string().trim().min(2, 'Address line 1 is required').max(160),
  line2: optionalTrimmedTextSchema(160),
  city: z.string().trim().min(2, 'City is required').max(100),
  state: z.string().trim().min(2, 'State is required').max(100),
  postalCode: z.string().trim().min(2, 'Postal code is required').max(32),
  country: z.string().trim().min(2, 'Country is required').max(100),
});

export type AddressInput = z.output<typeof addressInputSchema>;
