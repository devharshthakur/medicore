import { z } from 'zod';
import { APP_ROLES, MANAGED_STAFF_ROLES } from '../constants';

export const updateUserRoleSchema = z.object({
  role: z.enum(MANAGED_STAFF_ROLES),
});

export type UpdateUserRoleInput = z.output<typeof updateUserRoleSchema>;

export const listUsersQuerySchema = z.object({
  hospitalId: z.string().trim().min(1).max(120).optional(),
  role: z.enum(APP_ROLES).optional(),
});

export type ListUsersQuery = z.output<typeof listUsersQuerySchema>;
