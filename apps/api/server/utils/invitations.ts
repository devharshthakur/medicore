import { createHash, randomBytes } from 'node:crypto';

import { appRoles, type AppRole } from '@medcore/db';

/**
 * Who may invite whom. Super Admin is never invitable; the first one exists
 * only through the operator bootstrap.
 */
const INVITE_MATRIX: Partial<Record<AppRole, readonly AppRole[]>> = {
  'super-admin': ['hospital-admin'],
  'hospital-admin': ['doctor', 'nurse', 'receptionist', 'lab-technician', 'pharmacist', 'accountant'],
  receptionist: ['patient'],
};

export function allowedInviteRoles(inviterRole: AppRole): readonly AppRole[] {
  return INVITE_MATRIX[inviterRole] ?? [];
}

export function isInvitableRole(role: string): role is AppRole {
  return role !== 'super-admin' && (appRoles as readonly string[]).includes(role);
}

export function generateInvitationToken(): string {
  return randomBytes(32).toString('base64url');
}

export function hashInvitationToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}
