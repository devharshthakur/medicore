import { z } from 'zod';
import { MANAGED_STAFF_ROLES } from '../constants';

export const updateUserRoleSchema = z.object({
  role: z.enum(MANAGED_STAFF_ROLES),
});

export type UpdateUserRoleInput = z.output<typeof updateUserRoleSchema>;
