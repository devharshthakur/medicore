import type { BloodGroup, PatientGender } from '@medcore/db';

/**
 * Deterministic, realistic demo-data generation.
 *
 * A seeded PRNG produces the same dataset on every reset (relative to the
 * run date): people with matched names, genders, ages, blood groups,
 * addresses and emergency contacts; doctors whose specialisation matches
 * their department; and appointments without doctor/patient overlaps.
 */

export type Rng = () => number;

export function createRng(seed: number): Rng {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function intBetween(rng: Rng, min: number, max: number): number {
  return min + Math.floor(rng() * (max - min + 1));
}

export function pick<T>(rng: Rng, values: readonly T[]): T {
  return values[Math.floor(rng() * values.length)]!;
}

export function chance(rng: Rng, probability: number): boolean {
  return rng() < probability;
}

function shuffled<T>(rng: Rng, values: readonly T[]): T[] {
  const copy = [...values];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j]!, copy[i]!];
  }
  return copy;
}

const PHONE_PREFIXES = [
  '98',
  '99',
  '97',
  '96',
  '95',
  '94',
  '93',
  '92',
  '89',
  '88',
  '86',
  '70',
];

function uniquePhone(rng: Rng, used: Set<string>): string {
  for (;;) {
    const prefix = pick(rng, PHONE_PREFIXES);
    let digits = prefix;
    for (let i = 0; i < 8; i++) digits += String(intBetween(rng, 0, 9));
    const phone = `+91 ${digits.slice(0, 5)} ${digits.slice(5)}`;
    if (!used.has(phone)) {
      used.add(phone);
      return phone;
    }
  }
}

export function ageOn(dateOfBirth: string, on: Date): number {
  const [y = 2000, m = 1, d = 1] = dateOfBirth.split('-').map(Number);
  const at = Date.UTC(on.getUTCFullYear(), on.getUTCMonth(), on.getUTCDate());
  let age = on.getUTCFullYear() - y;
  if (at < Date.UTC(on.getUTCFullYear(), m - 1, d)) age -= 1;
  return Math.max(0, age);
}

function dateOfBirthForAge(rng: Rng, now: Date, ageYears: number): string {
  const year = now.getUTCFullYear() - ageYears;
  const month = intBetween(rng, 1, 12);
  const day = intBetween(rng, 1, 28);
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function randomAge(rng: Rng): number {
  const roll = rng();
  if (roll < 0.1) return intBetween(rng, 2, 12);
  if (roll < 0.18) return intBetween(rng, 13, 17);
  if (roll < 0.82) return intBetween(rng, 18, 64);
  return intBetween(rng, 65, 86);
}

const BLOOD_GROUPS: BloodGroup[] = [
  'O+',
  'O+',
  'O+',
  'O+',
  'B+',
  'B+',
  'B+',
  'B+',
  'A+',
  'A+',
  'A+',
  'AB+',
  'O-',
  'B-',
  'A-',
  'AB-',
];

export interface GeneratedPatientData {
  userId: string;
  profileId: string;
  addressId: string;
  name: string;
  email: string;
  hospitalId: string;
  mrn: string;
  gender: PatientGender;
  dateOfBirth: string;
  ageYears: number;
  bloodGroup: BloodGroup;
  phone: string;
  emergencyContactName: string;
  emergencyContactPhone: string;
  emergencyContactRelation: string;
  address: {
    line1: string;
    line2: string | null;
    city: string;
    state: string;
    postalCode: string;
    country: string;
  };
}

const FEMALE_NAMES = [
  'Priya Nair',
  'Sneha Patil',
  'Meera Joshi',
  'Kavya Reddy',
  'Divya Menon',
  'Pooja Desai',
  'Shruti Pawar',
  'Neha Gupta',
  'Isha Malhotra',
  'Ritu Saxena',
  'Tara Bhatt',
  'Lakshmi Venkat',
  'Sunita Kamble',
  'Anita Fernandes',
  'Grace Mathew',
  'Farah Khan',
] as const;

const MALE_NAMES = [
  'Rohan Mehta',
  'Vikram Singh',
  'Kabir Malhotra',
  'Arjun Rao',
  'Sanjay Verma',
  'Manoj Kumar',
  'Aditya Khanna',
  'Varun Shetty',
  'Karan Kapoor',
  'Ravi Shankar',
  'Deepak Tiwari',
  'Mohan Das',
  'Joseph DSilva',
  'Imran Ansari',
  'Harpreet Singh',
] as const;

const OTHER_NAMES = ['Alex Thomas', 'Aiden Mathew'] as const;

const FIRST_NAMES = [
  'Amit',
  'Ritu',
  'Suresh',
  'Meena',
  'Rajesh',
  'Kavita',
  'Anil',
  'Deepa',
  'Vijay',
  'Rekha',
  'Prakash',
  'Nirmala',
  'Ashok',
  'Seema',
  'Ramesh',
  'Usha',
] as const;

interface CityArea {
  area: string;
  postalCode: string;
}

const PUNE_AREAS: CityArea[] = [
  { area: 'Kothrud', postalCode: '411038' },
  { area: 'Baner', postalCode: '411045' },
  { area: 'Hinjewadi', postalCode: '411057' },
  { area: 'Wakad', postalCode: '411057' },
  { area: 'Kharadi', postalCode: '411014' },
  { area: 'Hadapsar', postalCode: '411028' },
  { area: 'Aundh', postalCode: '411007' },
  { area: 'Pimpri', postalCode: '411018' },
  { area: 'Viman Nagar', postalCode: '411014' },
  { area: 'Wagholi', postalCode: '412207' },
];

const HYDERABAD_AREAS: CityArea[] = [
  { area: 'Lakdi-ka-Pul', postalCode: '500004' },
  { area: 'Ameerpet', postalCode: '500016' },
  { area: 'Kukatpally', postalCode: '500072' },
  { area: 'Madhapur', postalCode: '500081' },
  { area: 'Begumpet', postalCode: '500016' },
  { area: 'Dilsukhnagar', postalCode: '500060' },
  { area: 'Secunderabad', postalCode: '500003' },
];

const BUILDINGS = [
  'Shree Heights',
  'Sai Enclave',
  'Lotus Residency',
  'Green Acres',
  'Pearl Plaza',
  'Orchid Homes',
  'Lake View Apartments',
  'Skyline Residency',
] as const;

function patientAddress(
  rng: Rng,
  hospitalId: string,
  primaryHospitalId: string,
): GeneratedPatientData['address'] {
  const isPrimary = hospitalId === primaryHospitalId;
  const { area, postalCode } = pick(
    rng,
    isPrimary ? PUNE_AREAS : HYDERABAD_AREAS,
  );
  const line1 = chance(rng, 0.55)
    ? `Flat ${intBetween(rng, 101, 1204)}, ${pick(rng, BUILDINGS)}, ${area}`
    : `${intBetween(rng, 12, 980)}, ${area} Main Road`;
  const line2 = chance(rng, 0.3)
    ? `Near ${pick(rng, ['central bus stop', 'city hospital', 'main market', 'railway station', 'public garden'])}`
    : null;
  return {
    line1,
    line2,
    city: isPrimary ? 'Pune' : 'Hyderabad',
    state: isPrimary ? 'Maharashtra' : 'Telangana',
    postalCode,
    country: 'India',
  };
}

export function buildGeneratedPatients(
  rng: Rng,
  now: Date,
  primaryHospitalId: string,
  secondaryHospitalId: string,
): GeneratedPatientData[] {
  const usedPhones = new Set<string>();
  const femaleNames = shuffled(rng, FEMALE_NAMES);
  const maleNames = shuffled(rng, MALE_NAMES);
  const otherNames = shuffled(rng, OTHER_NAMES);
  const genders = shuffled(rng, [
    ...Array.from({ length: 15 }, () => 'female' as const),
    ...Array.from({ length: 12 }, () => 'male' as const),
    ...Array.from({ length: 2 }, () => 'other' as const),
  ]);
  const hospitalIds = [
    ...Array.from({ length: 19 }, () => primaryHospitalId),
    ...Array.from({ length: 10 }, () => secondaryHospitalId),
  ];

  return hospitalIds.map((hospitalId, i) => {
    const n = i + 2;
    const gender = genders[i]!;
    const name =
      gender === 'female'
        ? femaleNames.pop()!
        : gender === 'male'
          ? maleNames.pop()!
          : otherNames.pop()!;
    const surname = name.split(' ').slice(1).join(' ');
    const ageYears = randomAge(rng);
    const relation =
      ageYears < 18
        ? 'Parent'
        : ageYears >= 65
          ? pick(rng, ['Son', 'Daughter'])
          : pick(rng, ['Spouse', 'Spouse', 'Parent', 'Sibling']);
    return {
      userId: `demo-gen-patient-${n}`,
      profileId: `demo-gen-patient-profile-${n}`,
      addressId: `demo-gen-address-${n}`,
      name,
      email: `patient${n}@medcore.local`,
      hospitalId,
      mrn: `MRN-DEMO${String(n).padStart(4, '0')}`,
      gender,
      dateOfBirth: dateOfBirthForAge(rng, now, ageYears),
      ageYears,
      bloodGroup: pick(rng, BLOOD_GROUPS),
      phone: uniquePhone(rng, usedPhones),
      emergencyContactName: `${pick(rng, FIRST_NAMES)} ${surname}`,
      emergencyContactPhone: uniquePhone(rng, usedPhones),
      emergencyContactRelation: relation,
      address: patientAddress(rng, hospitalId, primaryHospitalId),
    };
  });
}

export interface DoctorAvailabilitySeed {
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  slotDurationMinutes: number;
}

export interface GeneratedDoctorData {
  userId: string;
  profileId: string;
  name: string;
  email: string;
  hospitalId: string;
  departmentId: string;
  specialisation: string;
  licenseNumber: string;
  qualification: string;
  experienceYears: number;
  consultationFeeCents: number;
  phone: string;
  bio: string;
  slotDurationMinutes: number;
  availability: DoctorAvailabilitySeed[];
}

function formatTime(totalMinutes: number): string {
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function buildAvailability(
  rng: Rng,
  slotDurationMinutes: number,
): DoctorAvailabilitySeed[] {
  const days = shuffled(rng, [1, 2, 3, 4, 5, 6])
    .slice(0, 3)
    .sort((a, b) => a - b);
  return days.map((dayOfWeek) => {
    const start = pick(rng, [9 * 60 + 30, 10 * 60, 14 * 60, 16 * 60]);
    const length = pick(rng, [180, 240]);
    return {
      dayOfWeek,
      startTime: formatTime(start),
      endTime: formatTime(Math.min(start + length, 18 * 60)),
      slotDurationMinutes,
    };
  });
}

export function buildGeneratedDoctors(
  rng: Rng,
  primaryHospitalId: string,
  secondaryHospitalId: string,
  departmentIds: { cardiology: string; general: string; pediatrics: string },
  secondaryDepartmentIds: { general: string; pediatrics: string },
): GeneratedDoctorData[] {
  const curated = [
    {
      n: 2,
      name: 'Dr. Kavita Deshmukh',
      hospitalId: primaryHospitalId,
      departmentId: departmentIds.general,
      specialisation: 'General Medicine',
      licenseNumber: 'MMC/2008/01934',
      qualification: 'MD (General Medicine)',
      experienceYears: 18,
      consultationFeeCents: 90000,
      phone: '+91 98220 19341',
      bio: 'Senior physician managing hypertension, diabetes, thyroid disorders, and preventive care.',
      slotDurationMinutes: 20,
    },
    {
      n: 3,
      name: 'Dr. Sarah Mathew',
      hospitalId: primaryHospitalId,
      departmentId: departmentIds.pediatrics,
      specialisation: 'Pediatrics',
      licenseNumber: 'MMC/2013/07265',
      qualification: 'MD, DCH',
      experienceYears: 13,
      consultationFeeCents: 80000,
      phone: '+91 99300 72841',
      bio: 'Paediatrician covering newborn care, immunisation, growth monitoring, and childhood infections.',
      slotDurationMinutes: 15,
    },
    {
      n: 4,
      name: 'Dr. Imran Shaikh',
      hospitalId: primaryHospitalId,
      departmentId: departmentIds.cardiology,
      specialisation: 'Cardiology',
      licenseNumber: 'MMC/2015/04519',
      qualification: 'MD, DM (Cardiology)',
      experienceYears: 11,
      consultationFeeCents: 140000,
      phone: '+91 98671 30528',
      bio: 'Cardiologist specialising in echocardiography, arrhythmia evaluation, and cardiac risk management.',
      slotDurationMinutes: 30,
    },
    {
      n: 5,
      name: 'Dr. Rohit Sharma',
      hospitalId: primaryHospitalId,
      departmentId: departmentIds.general,
      specialisation: 'General Medicine',
      licenseNumber: 'MMC/2017/08803',
      qualification: 'MD (General Medicine)',
      experienceYears: 9,
      consultationFeeCents: 70000,
      phone: '+91 98230 76419',
      bio: 'General physician with interests in respiratory infections, metabolic disorders, and men\u2019s health.',
      slotDurationMinutes: 20,
    },
    {
      n: 6,
      name: 'Dr. Sneha Kulkarni',
      hospitalId: primaryHospitalId,
      departmentId: departmentIds.pediatrics,
      specialisation: 'Pediatrics',
      licenseNumber: 'MMC/2020/11247',
      qualification: 'MD (Paediatrics)',
      experienceYears: 6,
      consultationFeeCents: 65000,
      phone: '+91 97694 28153',
      bio: 'Paediatrician focused on infant nutrition, developmental milestones, and common childhood illnesses.',
      slotDurationMinutes: 15,
    },
    {
      n: 7,
      name: 'Dr. Divya Reddy',
      hospitalId: secondaryHospitalId,
      departmentId: secondaryDepartmentIds.general,
      specialisation: 'General Medicine',
      licenseNumber: 'TSMC/2016/20931',
      qualification: 'MD (General Medicine)',
      experienceYears: 10,
      consultationFeeCents: 60000,
      phone: '+91 98490 53172',
      bio: 'Physician managing diabetes, hypertension, and seasonal infections in outpatient practice.',
      slotDurationMinutes: 20,
    },
    {
      n: 8,
      name: 'Dr. Nikhil Verma',
      hospitalId: secondaryHospitalId,
      departmentId: secondaryDepartmentIds.pediatrics,
      specialisation: 'Pediatrics',
      licenseNumber: 'TSMC/2012/16408',
      qualification: 'MD, DCH',
      experienceYears: 14,
      consultationFeeCents: 75000,
      phone: '+91 97030 84561',
      bio: 'Paediatrician with experience in neonatal care, asthma clinics, and adolescent health.',
      slotDurationMinutes: 15,
    },
  ];

  return curated.map((doctor) => ({
    userId: `demo-gen-doctor-${doctor.n}`,
    profileId: `demo-gen-doctor-profile-${doctor.n}`,
    name: doctor.name,
    email: `doctor${doctor.n}@medcore.local`,
    hospitalId: doctor.hospitalId,
    departmentId: doctor.departmentId,
    specialisation: doctor.specialisation,
    licenseNumber: doctor.licenseNumber,
    qualification: doctor.qualification,
    experienceYears: doctor.experienceYears,
    consultationFeeCents: doctor.consultationFeeCents,
    phone: doctor.phone,
    bio: doctor.bio,
    slotDurationMinutes: doctor.slotDurationMinutes,
    availability: buildAvailability(rng, doctor.slotDurationMinutes),
  }));
}

export type AppointmentStatusSeed =
  | 'pending'
  | 'confirmed'
  | 'in_progress'
  | 'completed'
  | 'cancelled'
  | 'no_show';

export interface AppointmentSeed {
  id: string;
  hospitalId: string;
  patientId: string;
  doctorId: string;
  departmentId: string;
  startsAt: Date;
  endsAt: Date;
  status: AppointmentStatusSeed;
  isEmergency: boolean;
  createdAt: Date;
}

export interface AppointmentPatientRef {
  key: string;
  profileId: string;
  hospitalId: string;
}

export interface AppointmentDoctorRef {
  profileId: string;
  hospitalId: string;
  departmentId: string;
  slotDurationMinutes: number;
}

/** IST clinic slots stored as UTC instants (IST is UTC+5:30). */
function slotStart(now: Date, offsetDays: number, istMinutes: number): Date {
  const base = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate() + offsetDays,
  );
  return new Date(base + (istMinutes - 330) * 60_000);
}

export function buildAppointments(
  rng: Rng,
  now: Date,
  patients: AppointmentPatientRef[],
  doctors: AppointmentDoctorRef[],
): AppointmentSeed[] {
  const rows: AppointmentSeed[] = [];
  const doctorIntervals = new Map<string, Array<[number, number]>>();
  const patientIntervals = new Map<string, Array<[number, number]>>();

  const overlaps = (
    map: Map<string, Array<[number, number]>>,
    key: string,
    start: number,
    end: number,
  ) => (map.get(key) ?? []).some(([s, e]) => start < e && s < end);

  const book = (
    patient: AppointmentPatientRef,
    offsetDays: number,
    statusHint?: AppointmentStatusSeed,
  ): boolean => {
    const pool = doctors.filter((d) => d.hospitalId === patient.hospitalId);
    if (!pool.length) return false;
    // First candidate uses a random doctor/slot; retries walk the day in
    // 15-minute steps until both doctor and patient are free.
    let doctor = pick(rng, pool);
    const duration = doctor.slotDurationMinutes;
    let istMinutes = intBetween(rng, 9 * 60 + 30, 17 * 60 - duration);
    istMinutes -= istMinutes % 15;

    for (let attempt = 0; attempt < 48; attempt++) {
      if (attempt > 0 && attempt % 12 === 0) doctor = pick(rng, pool);
      const startsAt = slotStart(now, offsetDays, istMinutes);
      const endsAt = new Date(startsAt.getTime() + duration * 60_000);
      const startMs = startsAt.getTime();
      const endMs = endsAt.getTime();
      if (
        istMinutes + duration <= 17 * 60 + 30 &&
        !overlaps(doctorIntervals, doctor.profileId, startMs, endMs) &&
        !overlaps(patientIntervals, patient.profileId, startMs, endMs)
      ) {
        const status: AppointmentStatusSeed =
          statusHint ??
          (offsetDays < 0
            ? chance(rng, 0.08)
              ? 'no_show'
              : chance(rng, 0.08)
                ? 'cancelled'
                : 'completed'
            : offsetDays === 0
              ? 'confirmed'
              : chance(rng, 0.6)
                ? 'confirmed'
                : 'pending');
        rows.push({
          id: `demo-appt-${patient.key}-${rows.length}`,
          hospitalId: patient.hospitalId,
          patientId: patient.profileId,
          doctorId: doctor.profileId,
          departmentId: doctor.departmentId,
          startsAt,
          endsAt,
          status,
          isEmergency: chance(rng, 0.03),
          createdAt: new Date(
            startMs -
              intBetween(rng, 1, 6) * 86_400_000 -
              intBetween(rng, 0, 12) * 3_600_000,
          ),
        });
        doctorIntervals.set(doctor.profileId, [
          ...(doctorIntervals.get(doctor.profileId) ?? []),
          [startMs, endMs],
        ]);
        patientIntervals.set(patient.profileId, [
          ...(patientIntervals.get(patient.profileId) ?? []),
          [startMs, endMs],
        ]);
        return true;
      }
      istMinutes += 15;
      if (istMinutes + duration > 17 * 60 + 30) istMinutes = 9 * 60 + 30;
    }
    return false;
  };

  for (const [index, patient] of patients.entries()) {
    book(patient, -intBetween(rng, 2, 14));
    if (chance(rng, 0.55)) book(patient, -intBetween(rng, 15, 35));
    // A few patients also have a visit today so dashboards are alive on load.
    if (index % 9 === 4) book(patient, 0);
    if (chance(rng, 0.85)) book(patient, intBetween(rng, 1, 8));
  }

  return rows.sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
}

export type ScenarioKey =
  | 'urti'
  | 'fever'
  | 'hypertension'
  | 'diabetes'
  | 'gastroenteritis'
  | 'back_pain'
  | 'urticaria'
  | 'cardiac_review'
  | 'routine_check';

export interface SensitiveClinicalSeed {
  diagnosis: string;
  treatmentPlan: string;
  allergies: string[];
  adverseReactions: string[];
  medicationHistory: string[];
  familyHistory: {
    diabetes: boolean;
    hypertension: boolean;
    cancer: boolean;
    cardiac: boolean;
  } | null;
  vaccinations: Array<{
    date: string;
    vaccineName: string;
    batchNumber: string;
    nextDueDate: string | null;
  }>;
}

export interface ClinicalSeed {
  scenario: ScenarioKey;
  chiefComplaint: string;
  systolicBp: number;
  diastolicBp: number;
  pulse: number;
  temperatureC: number;
  spo2: number;
  heightCm: number;
  weightKg: number;
  bmi: number;
  diagnosisCode: string;
  sensitive: SensitiveClinicalSeed;
  note: string | null;
}

const CHILD_HEIGHTS: Record<number, number> = {
  2: 87,
  3: 96,
  4: 104,
  5: 110,
  6: 116,
  7: 122,
  8: 128,
  9: 133,
  10: 138,
  11: 144,
  12: 150,
  13: 157,
  14: 164,
  15: 168,
  16: 170,
  17: 172,
};

const CHILD_WEIGHTS: Record<number, number> = {
  2: 12,
  3: 14,
  4: 16,
  5: 18,
  6: 20,
  7: 23,
  8: 26,
  9: 29,
  10: 33,
  11: 36,
  12: 41,
  13: 46,
  14: 51,
  15: 55,
  16: 59,
  17: 63,
};

function heightFor(rng: Rng, ageYears: number, gender: PatientGender): number {
  if (ageYears < 18) {
    return (CHILD_HEIGHTS[ageYears] ?? 150) + intBetween(rng, -3, 3);
  }
  if (gender === 'male') return intBetween(rng, 162, 181);
  if (gender === 'female') return intBetween(rng, 152, 170);
  return intBetween(rng, 156, 176);
}

function weightFor(
  rng: Rng,
  ageYears: number,
  heightCm: number,
  bmiTarget: [number, number],
): number {
  if (ageYears < 18) {
    return Math.max(
      8,
      (CHILD_WEIGHTS[ageYears] ?? 55) + intBetween(rng, -2, 2),
    );
  }
  const bmi =
    intBetween(
      rng,
      Math.round(bmiTarget[0] * 10),
      Math.round(bmiTarget[1] * 10),
    ) / 10;
  return Math.round(bmi * (heightCm / 100) ** 2 * 10) / 10;
}

function pickScenario(
  rng: Rng,
  ageYears: number,
  departmentName: string,
): ScenarioKey {
  const adult = ageYears >= 18;
  const child = ageYears < 12;
  const roll = rng();
  if (child || departmentName === 'Pediatrics') {
    if (roll < 0.32) return 'urti';
    if (roll < 0.62) return 'fever';
    if (roll < 0.78) return 'routine_check';
    if (roll < 0.9) return 'gastroenteritis';
    return 'urticaria';
  }
  if (departmentName === 'Cardiology') {
    if (roll < 0.36) return 'cardiac_review';
    if (roll < 0.58) return 'hypertension';
    if (roll < 0.74) return 'diabetes';
    if (roll < 0.88) return 'routine_check';
    return 'urti';
  }
  if (roll < 0.22) return 'urti';
  if (!adult && roll < 0.34) return 'fever';
  if (adult && roll < 0.4) return 'hypertension';
  if (adult && ageYears >= 30 && roll < 0.56) return 'diabetes';
  if (roll < 0.66) return 'gastroenteritis';
  if (adult && roll < 0.76) return 'back_pain';
  if (roll < 0.83) return 'urticaria';
  return 'routine_check';
}

const SCENARIO_TEXT: Record<
  ScenarioKey,
  {
    code: string;
    diagnosis: string;
    treatment: string;
    complaints: string[];
    note: string;
  }
> = {
  urti: {
    code: 'J06.9',
    diagnosis: 'Acute upper respiratory infection',
    treatment:
      'Paracetamol as needed, warm fluids, and steam inhalation. Review if fever persists beyond 3 days.',
    complaints: [
      'Cough and cold since 2 days',
      'Sore throat and runny nose since yesterday',
      'Throat pain with mild cough',
    ],
    note: 'Advice given on hydration and rest. No antibiotic indicated at present; safety-netting explained.',
  },
  fever: {
    code: 'R50.9',
    diagnosis: 'Febrile illness, likely viral',
    treatment:
      'Weight-based paracetamol, adequate fluids, and lukewarm sponging. Blood count advised.',
    complaints: [
      'Fever since 1 day',
      'High fever with body ache',
      'Fever and reduced appetite since 2 days',
    ],
    note: 'Parent counselled on fluid intake and danger signs requiring review.',
  },
  hypertension: {
    code: 'I10',
    diagnosis: 'Essential hypertension',
    treatment:
      'Continue Amlodipine 5mg once daily, salt restriction, 30 minutes daily walk, and BP review in 2 weeks.',
    complaints: [
      'Known hypertension, routine BP check',
      'Headache since morning, known hypertensive',
    ],
    note: 'Home BP charting advised twice daily for one week.',
  },
  diabetes: {
    code: 'E11.9',
    diagnosis: 'Type 2 diabetes mellitus',
    treatment:
      'Continue Metformin 500mg twice daily after food, dietitian referral, HbA1c advised.',
    complaints: [
      'Known type 2 diabetes, routine review',
      'Follow-up for diabetes and weight control',
    ],
    note: 'Foot examination done. Hypoglycaemia precautions explained.',
  },
  gastroenteritis: {
    code: 'K52.9',
    diagnosis: 'Acute gastroenteritis',
    treatment:
      'Oral rehydration solution after each loose stool, light diet, and review if vomiting persists.',
    complaints: [
      'Loose stools since yesterday',
      'Vomiting and loose motions since morning',
    ],
    note: 'Explain ORS preparation and hand hygiene to the family.',
  },
  back_pain: {
    code: 'M54.50',
    diagnosis: 'Mechanical low back pain',
    treatment:
      'Ibuprofen after food as needed, heat therapy, posture correction, and physiotherapy referral.',
    complaints: [
      'Low back pain since 4 days',
      'Back ache after lifting heavy load',
    ],
    note: 'Red-flag symptoms absent. Ergonomic advice given.',
  },
  urticaria: {
    code: 'L50.9',
    diagnosis: 'Acute urticaria',
    treatment:
      'Cetirizine 10mg once daily for 5 days, avoid suspected trigger foods, review if swelling worsens.',
    complaints: [
      'Itchy raised rash since yesterday',
      'Skin itching and redness since morning',
    ],
    note: 'No lip or tongue swelling. Emergency advice explained.',
  },
  cardiac_review: {
    code: 'I20.9',
    diagnosis: 'Stable angina, periodic review',
    treatment:
      'Continue cardiac medication, exertional activity as tolerated, lipid profile advised, review in 4 weeks.',
    complaints: [
      'Chest discomfort on exertion, routine review',
      'Known ischemic heart disease, follow-up visit',
    ],
    note: 'Exertional symptoms assessed. ECG reviewed with patient.',
  },
  routine_check: {
    code: 'Z00.00',
    diagnosis: 'General adult health examination',
    treatment:
      'Lifestyle counselling on diet, exercise, and sleep. Routine investigations advised.',
    complaints: [
      'Annual health check',
      'Routine health check-up',
      'General health review',
    ],
    note: 'All systems reviewed. Preventive care discussed.',
  },
};

function formatDate(date: Date): string {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}`;
}

function vaccinationsFor(
  rng: Rng,
  dateOfBirth: string,
  ageYears: number,
  appointmentDate: Date,
): SensitiveClinicalSeed['vaccinations'] {
  const [y, m, d] = dateOfBirth.split('-').map(Number);
  const born = Date.UTC(y!, m! - 1, d!);
  const at = appointmentsSafeDate(appointmentDate);
  const addMonths = (months: number) => {
    const date = new Date(born);
    date.setUTCMonth(date.getUTCMonth() + months);
    return formatDate(date);
  };
  const code = (prefix: string) => `${prefix}-${intBetween(rng, 1000, 9899)}`;

  if (ageYears < 16) {
    const schedule: Array<{
      months: number;
      name: string;
      next: number | null;
    }> = [
      { months: 0, name: 'BCG', next: 6 },
      { months: 2, name: 'Pentavalent 1', next: 2 },
      { months: 4, name: 'Pentavalent 2', next: 5 },
      { months: 9, name: 'MMR 1', next: 9 },
      { months: 18, name: 'DPT Booster 1', next: 24 },
      { months: 24, name: 'Typhoid', next: 36 },
    ];
    return schedule
      .filter((entry) => addMonths(entry.months) < at)
      .slice(0, intBetween(rng, 2, Math.min(4, 6)))
      .map((entry, i, arr) => ({
        date: addMonths(entry.months),
        vaccineName: entry.name,
        batchNumber: code(entry.name.split(' ')[0]!.slice(0, 3).toUpperCase()),
        nextDueDate:
          i === arr.length - 1 && entry.next
            ? addMonths(entry.months + entry.next)
            : null,
      }));
  }
  if (chance(rng, 0.35)) {
    const yearsAgo = intBetween(rng, 1, 3);
    const date = new Date(
      appointmentDate.getTime() - yearsAgo * 365 * 86_400_000,
    );
    return [
      {
        date: formatDate(date),
        vaccineName: pick(rng, ['Influenza', 'Tetanus toxoid']),
        batchNumber: code('VAX'),
        nextDueDate: null,
      },
    ];
  }
  return [];
}

function appointmentsSafeDate(date: Date): string {
  return formatDate(date);
}

export function buildClinical(
  rng: Rng,
  patient: { dateOfBirth: string; gender: PatientGender },
  departmentName: string,
  appointmentDate: Date,
): ClinicalSeed {
  const ageYears = ageOn(patient.dateOfBirth, appointmentDate);
  const scenario = pickScenario(rng, ageYears, departmentName);
  const text = SCENARIO_TEXT[scenario];
  const heightCm = heightFor(rng, ageYears, patient.gender);
  const bmiTarget: [number, number] =
    scenario === 'diabetes' || scenario === 'hypertension'
      ? [25, 33]
      : scenario === 'cardiac_review'
        ? [24, 31]
        : [19, 28];
  const weightKg = weightFor(rng, ageYears, heightCm, bmiTarget);
  const bmi = Math.round((weightKg / (heightCm / 100) ** 2) * 10) / 10;

  const child = ageYears < 12;
  let systolicBp = child ? intBetween(rng, 92, 112) : intBetween(rng, 108, 128);
  let diastolicBp = child ? intBetween(rng, 56, 74) : intBetween(rng, 68, 84);
  let pulse = child ? intBetween(rng, 92, 120) : intBetween(rng, 64, 92);
  let temperatureC = Math.round((36.4 + rng() * 0.9) * 10) / 10;
  let spo2 = intBetween(rng, 97, 99);

  switch (scenario) {
    case 'fever':
      temperatureC = Math.round((37.9 + rng() * 0.8) * 10) / 10;
      pulse += intBetween(rng, 18, 32);
      break;
    case 'urti':
      temperatureC = Math.round((37.4 + rng() * 0.9) * 10) / 10;
      pulse += intBetween(rng, 6, 18);
      spo2 = intBetween(rng, 96, 99);
      break;
    case 'hypertension':
      systolicBp = intBetween(rng, 140, 166);
      diastolicBp = intBetween(rng, 88, 102);
      break;
    case 'gastroenteritis':
      pulse += intBetween(rng, 14, 26);
      temperatureC = Math.round((37.1 + rng() * 0.7) * 10) / 10;
      break;
    case 'cardiac_review':
      pulse = intBetween(rng, 62, 84);
      break;
    default:
      break;
  }

  const allergies: string[] = chance(rng, 0.12)
    ? [pick(rng, ['Penicillin', 'Sulfonamides', 'NSAIDs', 'Seafood'])]
    : [];
  const medicationHistory: string[] =
    scenario === 'hypertension'
      ? ['Amlodipine 5mg once daily']
      : scenario === 'diabetes'
        ? ['Metformin 500mg twice daily']
        : scenario === 'cardiac_review'
          ? ['Aspirin 75mg once daily', 'Atorvastatin 10mg at night']
          : ageYears >= 60 && chance(rng, 0.5)
            ? ['Multivitamin once daily']
            : [];

  const familyFlags = {
    diabetes: scenario === 'diabetes' ? chance(rng, 0.6) : chance(rng, 0.12),
    hypertension:
      scenario === 'hypertension' ? chance(rng, 0.6) : chance(rng, 0.15),
    cancer: chance(rng, 0.06),
    cardiac:
      scenario === 'cardiac_review' ? chance(rng, 0.5) : chance(rng, 0.1),
  };
  const familyHistory =
    familyFlags.diabetes ||
    familyFlags.hypertension ||
    familyFlags.cancer ||
    familyFlags.cardiac
      ? familyFlags
      : null;

  return {
    scenario,
    chiefComplaint: pick(rng, text.complaints),
    systolicBp,
    diastolicBp,
    pulse,
    temperatureC,
    spo2,
    heightCm,
    weightKg,
    bmi,
    diagnosisCode: text.code,
    sensitive: {
      diagnosis: text.diagnosis,
      treatmentPlan: text.treatment,
      allergies,
      adverseReactions: chance(rng, 0.05)
        ? ['Diclofenac - gastric discomfort']
        : [],
      medicationHistory,
      familyHistory,
      vaccinations: vaccinationsFor(
        rng,
        patient.dateOfBirth,
        ageYears,
        appointmentDate,
      ),
    },
    note: chance(rng, 0.55) ? text.note : null,
  };
}
