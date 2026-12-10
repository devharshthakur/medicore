export const APP_ROLES = [
  'super-admin',
  'hospital-admin',
  'doctor',
  'nurse',
  'receptionist',
  'lab-technician',
  'pharmacist',
  'accountant',
  'patient',
] as const;

export type AppRole = (typeof APP_ROLES)[number];

export const MANAGED_STAFF_ROLES = [
  'doctor',
  'nurse',
  'receptionist',
  'lab-technician',
  'pharmacist',
  'accountant',
] as const;

export type ManagedStaffRole = (typeof MANAGED_STAFF_ROLES)[number];

export function isManagedStaffRole(role: string): role is ManagedStaffRole {
  return (MANAGED_STAFF_ROLES as readonly string[]).includes(role);
}

export const HOSPITAL_STATUSES = ['pending', 'verified', 'suspended'] as const;

export type HospitalStatus = (typeof HOSPITAL_STATUSES)[number];

export const INVITATION_STATUSES = [
  'pending',
  'accepted',
  'revoked',
  'expired',
] as const;

export type InvitationStatus = (typeof INVITATION_STATUSES)[number];

export const INVITE_ROLE_MATRIX: Partial<Record<AppRole, readonly AppRole[]>> =
  {
    'super-admin': ['hospital-admin'],
    'hospital-admin': MANAGED_STAFF_ROLES,
    receptionist: ['patient'],
  };

export function allowedInviteRoles(inviterRole: AppRole): readonly AppRole[] {
  return INVITE_ROLE_MATRIX[inviterRole] ?? [];
}
