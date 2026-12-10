import type { PatientGender } from '@medcore/shared/constants';
import type { AddressDto } from '@medcore/shared/types';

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
