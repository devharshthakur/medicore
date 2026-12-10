import {
  APP_ROLES,
  BLOOD_GROUPS,
  HOSPITAL_STATUSES,
  PATIENT_GENDERS,
  type AppRole,
  type BloodGroup,
  type HospitalStatus,
  type PatientGender,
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
