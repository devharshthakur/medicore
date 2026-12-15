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

export const PRESCRIPTION_STATUSES = [
  'issued',
  'verified',
  'dispensed',
  'cancelled',
] as const;

export type PrescriptionStatus = (typeof PRESCRIPTION_STATUSES)[number];

export const PRESCRIPTION_FORMS = [
  'tablet',
  'capsule',
  'syrup',
  'injection',
  'topical',
  'drops',
  'other',
] as const;

export type PrescriptionForm = (typeof PRESCRIPTION_FORMS)[number];

export const PRESCRIPTION_FREQUENCIES = [
  'OD',
  'BD',
  'TDS',
  'QID',
  'SOS',
] as const;

export type PrescriptionFrequency = (typeof PRESCRIPTION_FREQUENCIES)[number];

export const LAB_ORDER_STATUSES = [
  'ordered',
  'sample_collected',
  'in_progress',
  'result_submitted',
  'approved',
  'rejected',
] as const;

export type LabOrderStatus = (typeof LAB_ORDER_STATUSES)[number];

export const LAB_RESULT_FLAGS = ['normal', 'low', 'high'] as const;

export type LabResultFlag = (typeof LAB_RESULT_FLAGS)[number];

export const ROOM_TYPES = [
  'general',
  'icu',
  'private',
  'emergency',
  'other',
] as const;

export type RoomType = (typeof ROOM_TYPES)[number];

export const BED_STATUSES = [
  'available',
  'occupied',
  'cleaning',
  'maintenance',
] as const;

export type BedStatus = (typeof BED_STATUSES)[number];

export const INVOICE_ITEM_SOURCES = [
  'manual',
  'consultation',
  'lab',
  'pharmacy',
  'room',
] as const;

export type InvoiceItemSource = (typeof INVOICE_ITEM_SOURCES)[number];

export const INSURANCE_CLAIM_STATUSES = [
  'submitted',
  'approved',
  'rejected',
] as const;

export type InsuranceClaimStatus = (typeof INSURANCE_CLAIM_STATUSES)[number];

export const NOTIFICATION_TYPES = [
  'appointment.confirmed',
  'appointment.reminder',
  'appointment.cancelled',
  'emergency_appointment',
  'lab.approved',
  'prescription.ready',
  'invoice.generated',
  'payment.received',
  'low_stock',
  'expiry.warning',
] as const;

export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

export const INVOICE_CURRENCY = 'INR' as const;

export type InvoiceCurrency = typeof INVOICE_CURRENCY;
