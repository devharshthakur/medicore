import { z } from 'zod';
import { APP_ROLES } from '../constants';
import { normalizedEmailSchema } from './common';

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
