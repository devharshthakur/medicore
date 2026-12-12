import type { AppRole, BloodGroup, PatientGender } from '@medcore/db';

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
    address: {
      id: 'demo-address-hospital',
      line1: '400 Meridian Medical Plaza',
      line2: 'Suite 100',
      city: 'Austin',
      state: 'TX',
      postalCode: '78701',
      country: 'United States',
    },
  },
  departments: [
    {
      id: 'demo-dept-cardiology',
      name: 'Cardiology',
      code: 'CARD',
      description:
        'Outpatient and inpatient cardiovascular diagnostics and care.',
      isActive: true,
    },
    {
      id: 'demo-dept-general-medicine',
      name: 'General Medicine',
      code: 'GENM',
      description:
        'Primary internal medicine consultations and preventive care.',
      isActive: true,
    },
    {
      id: 'demo-dept-pediatrics',
      name: 'Pediatrics',
      code: 'PEDS',
      description: 'Infant, child, and adolescent clinical services.',
      isActive: true,
    },
  ] as const,
  doctorProfile: {
    id: 'demo-doctor-profile',
    userId: 'demo-doctor',
    specialisation: 'Cardiology',
    licenseNumber: 'MED-2026-1001',
    qualification: 'MD, FACC',
    experienceYears: 12,
    consultationFeeCents: 15000,
    phone: '+1 555-0102',
    bio: 'Board-certified cardiologist specializing in preventive cardiology and echocardiography.',
    departments: [
      { departmentId: 'demo-dept-cardiology', isPrimary: true },
      { departmentId: 'demo-dept-general-medicine', isPrimary: false },
    ],
    availability: [
      {
        id: 'demo-avail-mon',
        departmentId: 'demo-dept-cardiology',
        dayOfWeek: 1,
        startTime: '09:00',
        endTime: '12:00',
        slotDurationMinutes: 30,
        isActive: true,
      },
      {
        id: 'demo-avail-wed',
        departmentId: 'demo-dept-cardiology',
        dayOfWeek: 3,
        startTime: '09:00',
        endTime: '12:00',
        slotDurationMinutes: 30,
        isActive: true,
      },
      {
        id: 'demo-avail-fri',
        departmentId: 'demo-dept-general-medicine',
        dayOfWeek: 5,
        startTime: '13:00',
        endTime: '16:00',
        slotDurationMinutes: 30,
        isActive: true,
      },
    ],
  } as const,
  patientProfile: {
    id: 'demo-patient-profile',
    userId: 'demo-patient',
    mrn: 'MRN-DEMO0001',
    dateOfBirth: '1990-05-14',
    gender: 'female' satisfies PatientGender,
    bloodGroup: 'O+' satisfies BloodGroup,
    phone: '+1 555-0190',
    emergencyContactName: 'Alex Rivera',
    emergencyContactPhone: '+1 555-0191',
    emergencyContactRelation: 'Spouse',
    address: {
      id: 'demo-address-patient',
      line1: '742 Cedar Grove Ave',
      line2: 'Apt 3B',
      city: 'Austin',
      state: 'TX',
      postalCode: '78704',
      country: 'United States',
    },
  } as const,
  appointments: [
    {
      id: 'demo-appointment-past',
      departmentId: 'demo-dept-cardiology',
      offsetDays: -3,
      startTime: '09:00',
      durationMinutes: 30,
      status: 'completed',
    },
    {
      id: 'demo-appointment-confirmed',
      departmentId: 'demo-dept-cardiology',
      offsetDays: 1,
      startTime: '09:30',
      durationMinutes: 30,
      status: 'confirmed',
    },
    {
      id: 'demo-appointment-pending',
      departmentId: 'demo-dept-general-medicine',
      offsetDays: 4,
      startTime: '14:00',
      durationMinutes: 30,
      status: 'pending',
    },
  ] as const,
  medicalRecords: [
    {
      id: 'demo-medical-record-past',
      appointmentId: 'demo-appointment-past',
    },
  ] as const,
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
