import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

import { user } from './auth';
import { department, patient } from './clinical';
import { bedStatus } from './enums';
import { hospital } from './organization';

export const hospitalRoom = pgTable(
  'hospital_room',
  {
    id: text('id').primaryKey(),
    hospitalId: text('hospital_id')
      .notNull()
      .references(() => hospital.id, { onDelete: 'cascade' }),
    departmentId: text('department_id').references(() => department.id, {
      onDelete: 'set null',
    }),
    name: text('name').notNull(),
    roomType: text('room_type').notNull().default('general'),
    dailyRateMinor: integer('daily_rate_minor').default(0).notNull(),
    isActive: boolean('is_active').default(true).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    index('hospital_room_hospital_id_idx').on(table.hospitalId),
    uniqueIndex('hospital_room_hospital_name_unique').on(
      table.hospitalId,
      table.name,
    ),
    check(
      'hospital_room_daily_rate_non_negative',
      sql`${table.dailyRateMinor} >= 0`,
    ),
  ],
);

export const hospitalBed = pgTable(
  'hospital_bed',
  {
    id: text('id').primaryKey(),
    hospitalId: text('hospital_id')
      .notNull()
      .references(() => hospital.id, { onDelete: 'cascade' }),
    roomId: text('room_id')
      .notNull()
      .references(() => hospitalRoom.id, { onDelete: 'cascade' }),
    label: text('label').notNull(),
    status: bedStatus('status').default('available').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    index('hospital_bed_hospital_id_idx').on(table.hospitalId),
    index('hospital_bed_room_id_idx').on(table.roomId),
    uniqueIndex('hospital_bed_room_label_unique').on(table.roomId, table.label),
  ],
);

export const bedAssignment = pgTable(
  'bed_assignment',
  {
    id: text('id').primaryKey(),
    hospitalId: text('hospital_id')
      .notNull()
      .references(() => hospital.id, { onDelete: 'restrict' }),
    bedId: text('bed_id')
      .notNull()
      .references(() => hospitalBed.id, { onDelete: 'restrict' }),
    patientId: text('patient_id')
      .notNull()
      .references(() => patient.id, { onDelete: 'restrict' }),
    admittedById: text('admitted_by_id')
      .notNull()
      .references(() => user.id, { onDelete: 'restrict' }),
    admittedAt: timestamp('admitted_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    dischargedById: text('discharged_by_id').references(() => user.id, {
      onDelete: 'set null',
    }),
    dischargedAt: timestamp('discharged_at', { withTimezone: true }),
    notes: text('notes'),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index('bed_assignment_hospital_id_idx').on(table.hospitalId),
    index('bed_assignment_patient_id_idx').on(table.patientId),
    uniqueIndex('bed_assignment_active_bed_unique')
      .on(table.bedId)
      .where(sql`${table.dischargedAt} is null`),
    uniqueIndex('bed_assignment_active_patient_unique')
      .on(table.patientId)
      .where(sql`${table.dischargedAt} is null`),
  ],
);
