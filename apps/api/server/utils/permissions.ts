import type { AppRole } from '@medcore/db';
import { HTTPError } from 'nitro';

import type { AuthContext } from './session.ts';

export const MANAGED_STAFF_ROLES = ['doctor', 'nurse', 'receptionist', 'lab-technician', 'pharmacist', 'accountant'] as const;

export type ManagedStaffRole = (typeof MANAGED_STAFF_ROLES)[number];

export const ENDPOINT_ROLES = {
  'hospitals.create': ['super-admin'],
  'hospitals.verify': ['super-admin'],
  'invitations.create': ['super-admin', 'hospital-admin', 'receptionist'],
  'users.read': ['super-admin', 'hospital-admin'],
  'users.role-change': ['hospital-admin'],
  'users.deactivate-staff': ['hospital-admin'],
  'users.deactivate-admin': ['super-admin'],
} as const satisfies Record<string, readonly AppRole[]>;

export type EndpointPermission = keyof typeof ENDPOINT_ROLES;

export function requirePermission(context: AuthContext, permission: EndpointPermission): void {
  const allowed: readonly AppRole[] = ENDPOINT_ROLES[permission];

  if (!allowed.includes(context.user.role)) {
    throw new HTTPError({ status: 403, message: 'Forbidden' });
  }
}
