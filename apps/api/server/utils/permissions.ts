import type { AppRole } from '@medcore/shared/constants';

import { AppError } from './app-error.ts';
import type { AuthContext } from './session.ts';

export const ENDPOINT_ROLES = {
  'hospitals.list': ['super-admin'],
  'hospitals.create': ['super-admin'],
  'hospitals.verify': ['super-admin'],
  'invitations.list': ['super-admin', 'hospital-admin', 'receptionist'],
  'invitations.create': ['super-admin', 'hospital-admin', 'receptionist'],
  'users.list': ['super-admin', 'hospital-admin'],
  'users.read': ['super-admin', 'hospital-admin'],
  'users.role-change': ['hospital-admin'],
  'users.deactivate-staff': ['hospital-admin'],
  'users.deactivate-admin': ['super-admin'],
} as const satisfies Record<string, readonly AppRole[]>;

export type EndpointPermission = keyof typeof ENDPOINT_ROLES;

export function requirePermission(
  context: AuthContext,
  permission: EndpointPermission,
): void {
  const allowed: readonly AppRole[] = ENDPOINT_ROLES[permission];

  if (!allowed.includes(context.user.role)) {
    throw new AppError({
      status: 403,
      code: 'FORBIDDEN',
      message: 'Forbidden',
    });
  }
}
