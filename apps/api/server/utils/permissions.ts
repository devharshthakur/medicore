import { APP_ROLES, type AppRole } from '@medcore/shared/constants';

import { AppError } from './app-error.ts';
import type { AuthContext } from './session.ts';

export const ENDPOINT_ROLES = {
  'hospitals.list': ['super-admin'],
  'hospitals.create': ['super-admin'],
  'hospitals.verify': ['super-admin'],
  'hospitals.update-time-zone': ['super-admin', 'hospital-admin'],
  'appointments.slots': ['patient', 'receptionist'],
  'appointments.book': ['patient', 'receptionist'],
  'appointments.list': ['patient', 'receptionist', 'doctor'],
  'appointments.status': ['patient', 'receptionist', 'doctor'],
  'encounters.start': ['doctor'],
  'medical-records.read': ['doctor', 'nurse', 'patient'],
  'medical-records.note.create': ['doctor'],
  'billing.visits': ['receptionist', 'accountant'],
  'invoices.list': ['receptionist', 'accountant', 'patient'],
  'invoices.read': ['receptionist', 'accountant', 'patient'],
  'invoices.create': ['receptionist', 'accountant'],
  'invoices.update': ['receptionist', 'accountant'],
  'invoices.finalize': ['receptionist', 'accountant'],
  'invoices.pay': ['receptionist', 'accountant'],
  'invoices.receipt.resend': ['receptionist', 'accountant'],
  'invitations.list': ['super-admin', 'hospital-admin', 'receptionist'],
  'invitations.create': ['super-admin', 'hospital-admin', 'receptionist'],
  'users.list': ['super-admin', 'hospital-admin'],
  'users.read': ['super-admin', 'hospital-admin'],
  'users.role-change': ['hospital-admin'],
  'users.deactivate-staff': ['hospital-admin'],
  'users.deactivate-admin': ['super-admin'],
  'departments.list': APP_ROLES,
  'departments.create': ['super-admin', 'hospital-admin'],
  'departments.update': ['super-admin', 'hospital-admin'],
  'doctors.list': APP_ROLES,
  'doctors.read': APP_ROLES,
  'doctors.candidates': ['super-admin', 'hospital-admin'],
  'doctors.create': ['super-admin', 'hospital-admin'],
  'doctors.update': ['super-admin', 'hospital-admin'],
  'doctors.delete': ['super-admin', 'hospital-admin'],
  'doctors.availability.read': APP_ROLES,
  'doctors.availability.write': ['super-admin', 'hospital-admin', 'doctor'],
  'patients.list': [
    'super-admin',
    'hospital-admin',
    'receptionist',
    'doctor',
    'nurse',
  ],
  'patients.read': [
    'super-admin',
    'hospital-admin',
    'receptionist',
    'doctor',
    'nurse',
  ],
  'patients.candidates': ['super-admin', 'hospital-admin', 'receptionist'],
  'patients.create': ['super-admin', 'hospital-admin', 'receptionist'],
  'patients.update': ['super-admin', 'hospital-admin', 'receptionist'],
  'patients.delete': ['super-admin', 'hospital-admin'],
  'patients.self.read': ['patient'],
  'patients.self.upsert': ['patient'],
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
