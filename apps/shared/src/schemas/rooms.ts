import { z } from 'zod';

import { BED_STATUSES, ROOM_TYPES } from '../constants';

export const createRoomSchema = z.object({
  name: z.string().trim().min(1).max(120),
  roomType: z.enum(ROOM_TYPES).default('general'),
  departmentId: z.string().trim().min(1).max(120).nullable().optional(),
  dailyRateMinor: z.number().int().min(0).max(100_000_000).default(0),
});

export type CreateRoomInput = z.output<typeof createRoomSchema>;

export const updateRoomSchema = createRoomSchema
  .partial()
  .extend({ isActive: z.boolean().optional() });

export type UpdateRoomInput = z.output<typeof updateRoomSchema>;

export const createBedSchema = z.object({
  label: z.string().trim().min(1).max(40),
});

export type CreateBedInput = z.output<typeof createBedSchema>;

export const admitPatientSchema = z.object({
  patientId: z.string().trim().min(1).max(120),
  notes: z.string().trim().max(1000).nullable().optional(),
});

export type AdmitPatientInput = z.output<typeof admitPatientSchema>;

export const listBedsQuerySchema = z.object({
  roomId: z.string().trim().min(1).max(120).optional(),
  status: z.enum(BED_STATUSES).optional(),
});

export type ListBedsQuery = z.output<typeof listBedsQuerySchema>;
