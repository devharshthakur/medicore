import {
  APP_ROLES,
  APPOINTMENT_STATUSES,
  BLOOD_GROUPS,
  HOSPITAL_STATUSES,
  INVOICE_STATUSES,
  INSURANCE_CLAIM_STATUSES,
  BED_STATUSES,
  LAB_ORDER_STATUSES,
  PATIENT_GENDERS,
  PRESCRIPTION_STATUSES,
  type AppRole,
  type BloodGroup,
  type HospitalStatus,
  type InvoiceStatus,
  type PatientGender,
  type PrescriptionStatus,
} from '@medcore/shared/constants';
import { pgEnum } from 'drizzle-orm/pg-core';

export const appRoles = APP_ROLES;
export type { AppRole };

export const appRole = pgEnum('app_role', APP_ROLES);

export const hospitalStatuses = HOSPITAL_STATUSES;
export type { HospitalStatus };

export const hospitalStatus = pgEnum('hospital_status', HOSPITAL_STATUSES);

export const patientGenders = PATIENT_GENDERS;
export type { PatientGender };

export const patientGender = pgEnum('patient_gender', PATIENT_GENDERS);

export const bloodGroups = BLOOD_GROUPS;
export type { BloodGroup };

export const bloodGroup = pgEnum('blood_group', BLOOD_GROUPS);

export const appointmentStatus = pgEnum(
  'appointment_status',
  APPOINTMENT_STATUSES,
);

export const invoiceStatuses = INVOICE_STATUSES;
export type { InvoiceStatus };

export const invoiceStatus = pgEnum('invoice_status', INVOICE_STATUSES);

export const prescriptionStatuses = PRESCRIPTION_STATUSES;
export type { PrescriptionStatus };

export const prescriptionStatus = pgEnum(
  'prescription_status',
  PRESCRIPTION_STATUSES,
);

export const labOrderStatuses = LAB_ORDER_STATUSES;

export const labOrderStatus = pgEnum('lab_order_status', LAB_ORDER_STATUSES);

export const bedStatuses = BED_STATUSES;

export const bedStatus = pgEnum('bed_status', BED_STATUSES);

export const insuranceClaimStatuses = INSURANCE_CLAIM_STATUSES;

export const insuranceClaimStatus = pgEnum(
  'insurance_claim_status',
  INSURANCE_CLAIM_STATUSES,
);
