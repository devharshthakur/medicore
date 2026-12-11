import {
  BLOOD_GROUPS,
  PATIENT_GENDERS,
  type BloodGroup,
  type PatientGender,
} from '@medcore/shared/constants';
import type { UpsertOwnPatientProfileInput } from '@medcore/shared/schemas';
import type { AddressDto, PatientDto } from '@medcore/shared/types';

export const DAY_OF_WEEK_LABELS = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const;

export const DAY_OF_WEEK_SHORT_LABELS = [
  'Sun',
  'Mon',
  'Tue',
  'Wed',
  'Thu',
  'Fri',
  'Sat',
] as const;

export const PATIENT_GENDER_LABELS: Record<PatientGender, string> = {
  male: 'Male',
  female: 'Female',
  other: 'Other',
  prefer_not_to_say: 'Prefer not to say',
};

export function formatDayOfWeek(day: number): string {
  return DAY_OF_WEEK_LABELS[day] ?? `Day ${day}`;
}

export function formatDayOfWeekShort(day: number): string {
  return DAY_OF_WEEK_SHORT_LABELS[day] ?? `D${day}`;
}

export function formatGender(gender: PatientGender): string {
  return PATIENT_GENDER_LABELS[gender];
}

export const PATIENT_GENDER_ITEMS = PATIENT_GENDERS.map((gender) => ({
  label: formatGender(gender),
  value: gender,
}));

export const BLOOD_GROUP_ITEMS = [
  { label: 'Not specified', value: 'none' },
  ...BLOOD_GROUPS.map((group) => ({ label: group, value: group })),
];

// The form keeps `bloodGroup: 'none'` and flattened address fields so every
// input can bind to a plain string; `toPatientProfileInput` maps it to the API shape.
export interface PatientFormState {
  dateOfBirth: string;
  gender: PatientGender;
  bloodGroup: 'none' | BloodGroup;
  phone: string;
  emergencyContactName: string;
  emergencyContactPhone: string;
  emergencyContactRelation: string;
  includeAddress: boolean;
  addressLine1: string;
  addressLine2: string;
  addressCity: string;
  addressState: string;
  addressPostalCode: string;
  addressCountry: string;
}

export function createPatientFormState(
  patient?: PatientDto | null,
): PatientFormState {
  if (!patient) {
    return {
      dateOfBirth: '',
      gender: 'prefer_not_to_say',
      bloodGroup: 'none',
      phone: '',
      emergencyContactName: '',
      emergencyContactPhone: '',
      emergencyContactRelation: '',
      includeAddress: false,
      addressLine1: '',
      addressLine2: '',
      addressCity: '',
      addressState: '',
      addressPostalCode: '',
      addressCountry: '',
    };
  }

  return {
    dateOfBirth: patient.dateOfBirth,
    gender: patient.gender,
    bloodGroup: patient.bloodGroup ?? 'none',
    phone: patient.phone ?? '',
    emergencyContactName: patient.emergencyContactName ?? '',
    emergencyContactPhone: patient.emergencyContactPhone ?? '',
    emergencyContactRelation: patient.emergencyContactRelation ?? '',
    includeAddress: patient.address !== null,
    addressLine1: patient.address?.line1 ?? '',
    addressLine2: patient.address?.line2 ?? '',
    addressCity: patient.address?.city ?? '',
    addressState: patient.address?.state ?? '',
    addressPostalCode: patient.address?.postalCode ?? '',
    addressCountry: patient.address?.country ?? '',
  };
}

export function toPatientProfileInput(
  state: PatientFormState,
): UpsertOwnPatientProfileInput {
  return {
    dateOfBirth: state.dateOfBirth,
    gender: state.gender,
    bloodGroup: state.bloodGroup === 'none' ? null : state.bloodGroup,
    phone: state.phone,
    emergencyContactName: state.emergencyContactName,
    emergencyContactPhone: state.emergencyContactPhone,
    emergencyContactRelation: state.emergencyContactRelation,
    address: state.includeAddress
      ? {
          line1: state.addressLine1,
          line2: state.addressLine2,
          city: state.addressCity,
          state: state.addressState,
          postalCode: state.addressPostalCode,
          country: state.addressCountry,
        }
      : null,
  };
}

export function matchesSearch(
  search: string,
  ...values: Array<string | null | undefined>
): boolean {
  const query = search.trim().toLowerCase();

  return !query || values.some((value) => value?.toLowerCase().includes(query));
}

export function formatCurrencyCents(cents: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
  }).format(cents / 100);
}

export function formatIsoDate(value: string | null | undefined): string {
  if (!value) {
    return '—';
  }

  const parsed = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) {
    return value;
  }

  return new Intl.DateTimeFormat('en-US', {
    dateStyle: 'medium',
    timeZone: 'UTC',
  }).format(parsed);
}

export function formatAddress(address: AddressDto | null | undefined): string {
  if (!address) {
    return '—';
  }

  return [
    address.line1,
    address.line2,
    `${address.city}, ${address.state} ${address.postalCode}`,
    address.country,
  ]
    .filter(Boolean)
    .join(', ');
}
