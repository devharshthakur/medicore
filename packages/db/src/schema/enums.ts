import {
  APP_ROLES,
  HOSPITAL_STATUSES,
  type AppRole,
  type HospitalStatus,
} from '@medcore/shared/constants';
import { pgEnum } from 'drizzle-orm/pg-core';

export const appRoles = APP_ROLES;
export type { AppRole };

export const appRole = pgEnum('app_role', APP_ROLES);

export const hospitalStatuses = HOSPITAL_STATUSES;
export type { HospitalStatus };

export const hospitalStatus = pgEnum('hospital_status', HOSPITAL_STATUSES);
