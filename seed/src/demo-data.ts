import type { AppRole } from '@medcore/db';

export interface DemoAccount {
  readonly id: string;
  readonly accountId: string;
  readonly name: string;
  readonly email: string;
  readonly role: AppRole;
  readonly hospitalScoped: boolean;
}

export const DEMO = {
  hospital: {
    id: 'demo-hospital',
    name: 'Meridian General Hospital',
    slug: 'meridian-general',
  },
  password: 'MedCore-Demo-2026',
  accounts: [
    {
      id: 'demo-super-admin',
      accountId: 'demo-super-admin-account',
      name: 'Demo Super Admin',
      email: 'superadmin@medcore.local',
      role: 'super-admin',
      hospitalScoped: false,
    },
    {
      id: 'demo-hospital-admin',
      accountId: 'demo-hospital-admin-account',
      name: 'Demo Hospital Admin',
      email: 'admin@medcore.local',
      role: 'hospital-admin',
      hospitalScoped: true,
    },
    {
      id: 'demo-doctor',
      accountId: 'demo-doctor-account',
      name: 'Demo Doctor',
      email: 'doctor@medcore.local',
      role: 'doctor',
      hospitalScoped: true,
    },
    {
      id: 'demo-nurse',
      accountId: 'demo-nurse-account',
      name: 'Demo Nurse',
      email: 'nurse@medcore.local',
      role: 'nurse',
      hospitalScoped: true,
    },
    {
      id: 'demo-receptionist',
      accountId: 'demo-receptionist-account',
      name: 'Demo Receptionist',
      email: 'receptionist@medcore.local',
      role: 'receptionist',
      hospitalScoped: true,
    },
    {
      id: 'demo-lab-technician',
      accountId: 'demo-lab-technician-account',
      name: 'Demo Lab Technician',
      email: 'lab@medcore.local',
      role: 'lab-technician',
      hospitalScoped: true,
    },
    {
      id: 'demo-pharmacist',
      accountId: 'demo-pharmacist-account',
      name: 'Demo Pharmacist',
      email: 'pharmacist@medcore.local',
      role: 'pharmacist',
      hospitalScoped: true,
    },
    {
      id: 'demo-accountant',
      accountId: 'demo-accountant-account',
      name: 'Demo Accountant',
      email: 'accountant@medcore.local',
      role: 'accountant',
      hospitalScoped: true,
    },
    {
      id: 'demo-patient',
      accountId: 'demo-patient-account',
      name: 'Demo Patient',
      email: 'demo@medcore.local',
      role: 'patient',
      hospitalScoped: true,
    },
  ] satisfies readonly DemoAccount[],
} as const;
