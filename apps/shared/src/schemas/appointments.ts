import { z } from 'zod';

import { APPOINTMENT_STATUSES } from '../constants';
import { isoDateSchema } from './common';

const id = z.string().trim().min(1).max(120);
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:mm format');

export const appointmentSlotsQuerySchema = z.object({
  hospitalId: id,
  doctorId: id,
  departmentId: id,
  patientId: id.optional(),
  date: isoDateSchema,
});

export const bookAppointmentSchema = appointmentSlotsQuerySchema.extend({
  time,
  isEmergency: z.boolean().default(false),
  durationMinutes: z.number().int().min(1).max(1440).optional(),
});

export const listAppointmentsQuerySchema = z.object({
  hospitalId: id.optional(),
});

export const updateAppointmentStatusSchema = z.object({
  status: z.enum(APPOINTMENT_STATUSES),
});

export type AppointmentSlotsQuery = z.output<
  typeof appointmentSlotsQuerySchema
>;
export type BookAppointmentInput = z.output<typeof bookAppointmentSchema>;
export type ListAppointmentsQuery = z.output<
  typeof listAppointmentsQuerySchema
>;
export type UpdateAppointmentStatusInput = z.output<
  typeof updateAppointmentStatusSchema
>;
