import { z } from 'zod';
import { APP_ROLES } from '../constants';
import { normalizedEmailSchema, passwordFieldSchema } from './common';

export const createInvitationSchema = z.object({
  email: normalizedEmailSchema,
  role: z.enum(APP_ROLES),
  hospitalId: z.string().min(1).max(120).optional(),
});

export type CreateInvitationInput = z.output<typeof createInvitationSchema>;

export const acceptInvitationSchema = z.object({
  token: z.string().min(20).max(200),
  name: z.string().trim().min(1).max(120),
  password: z.string().min(8).max(128),
});

export type AcceptInvitationInput = z.output<typeof acceptInvitationSchema>;

export const acceptInvitationFormSchema = z
  .object({
    name: z
      .string('Name is required')
      .trim()
      .min(1, 'Name is required')
      .max(120, 'Name must be at most 120 characters'),
    password: passwordFieldSchema,
    confirmPassword: z.string('Re-enter your password'),
  })
  .refine((data) => data.password === data.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Passwords do not match',
  });

export type AcceptInvitationFormInput = z.output<
  typeof acceptInvitationFormSchema
>;

export const listInvitationsQuerySchema = z.object({
  hospitalId: z.string().trim().min(1).max(120).optional(),
});

export type ListInvitationsQuery = z.output<typeof listInvitationsQuerySchema>;
