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

export const PATIENT_GENDERS = [
  'male',
  'female',
  'other',
  'prefer_not_to_say',
] as const;

export type PatientGender = (typeof PATIENT_GENDERS)[number];

export const BLOOD_GROUPS = [
  'A+',
  'A-',
  'B+',
  'B-',
  'AB+',
  'AB-',
  'O+',
  'O-',
] as const;

export type BloodGroup = (typeof BLOOD_GROUPS)[number];

export const DAYS_OF_WEEK = [0, 1, 2, 3, 4, 5, 6] as const;

export type DayOfWeek = (typeof DAYS_OF_WEEK)[number];

export const APPOINTMENT_STATUSES = [
  'pending',
  'confirmed',
  'in_progress',
  'completed',
  'cancelled',
  'no_show',
] as const;

export type AppointmentStatus = (typeof APPOINTMENT_STATUSES)[number];

export const INVOICE_STATUSES = ['draft', 'finalized', 'paid'] as const;

export type InvoiceStatus = (typeof INVOICE_STATUSES)[number];

export const INVOICE_CURRENCY = 'INR' as const;

export type InvoiceCurrency = typeof INVOICE_CURRENCY;
