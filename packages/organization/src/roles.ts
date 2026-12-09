export const MANAGED_STAFF_ROLES = ['doctor', 'nurse', 'receptionist', 'lab-technician', 'pharmacist', 'accountant'] as const;

export type ManagedStaffRole = (typeof MANAGED_STAFF_ROLES)[number];
