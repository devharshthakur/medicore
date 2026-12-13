import {
  getDayOfWeek,
  parseDate,
  parseDateTime,
} from '@internationalized/date';

interface AvailabilityRule {
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  slotDurationMinutes: number;
  isActive: boolean;
}

export interface AppointmentSlot {
  startsAt: Date;
  endsAt: Date;
}

function minutes(value: string): number {
  const [hours, mins] = value.split(':').map(Number);
  return hours! * 60 + mins!;
}

function localTime(date: string, minute: number): string {
  const hours = Math.floor(minute / 60);
  const mins = minute % 60;
  return `${date}T${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
}

export function buildAppointmentSlots(
  date: string,
  timeZone: string,
  rules: readonly AvailabilityRule[],
  now: Date,
): AppointmentSlot[] {
  const day = getDayOfWeek(parseDate(date), 'en-US', 'sun');
  const slots: AppointmentSlot[] = [];

  for (const rule of rules) {
    if (!rule.isActive || rule.dayOfWeek !== day) continue;
    const end = minutes(rule.endTime);
    for (
      let start = minutes(rule.startTime);
      start + rule.slotDurationMinutes <= end;
      start += rule.slotDurationMinutes
    ) {
      try {
        const startsAt = parseDateTime(localTime(date, start)).toDate(
          timeZone,
          'reject',
        );
        const endsAt = parseDateTime(
          localTime(date, start + rule.slotDurationMinutes),
        ).toDate(timeZone, 'reject');
        if (
          startsAt > now &&
          endsAt.getTime() - startsAt.getTime() ===
            rule.slotDurationMinutes * 60_000
        ) {
          slots.push({ startsAt, endsAt });
        }
      } catch (error) {
        if (!(error instanceof RangeError)) throw error;
      }
    }
  }

  return slots.sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
}
