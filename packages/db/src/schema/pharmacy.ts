import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  date,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

import { user } from './auth';
import { doctor, medicalRecord, patient } from './clinical';
import { prescriptionStatus } from './enums';
import { hospital } from './organization';

export const medicine = pgTable(
  'medicine',
  {
    id: text('id').primaryKey(),
    hospitalId: text('hospital_id')
      .notNull()
      .references(() => hospital.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    genericName: text('generic_name'),
    form: text('form').notNull(),
    unit: text('unit').notNull().default('piece'),
    reorderLevel: integer('reorder_level').default(10).notNull(),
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
    index('medicine_hospital_id_idx').on(table.hospitalId),
    uniqueIndex('medicine_hospital_name_unique').on(
      table.hospitalId,
      table.name,
    ),
    check(
      'medicine_reorder_level_non_negative',
      sql`${table.reorderLevel} >= 0`,
    ),
  ],
);

export const medicineBatch = pgTable(
  'medicine_batch',
  {
    id: text('id').primaryKey(),
    hospitalId: text('hospital_id')
      .notNull()
      .references(() => hospital.id, { onDelete: 'cascade' }),
    medicineId: text('medicine_id')
      .notNull()
      .references(() => medicine.id, { onDelete: 'cascade' }),
    batchNumber: text('batch_number').notNull(),
    manufactureDate: date('manufacture_date').notNull(),
    expiryDate: date('expiry_date').notNull(),
    quantity: integer('quantity').default(0).notNull(),
    unitCostMinor: integer('unit_cost_minor').default(0).notNull(),
    mrpMinor: integer('mrp_minor').default(0).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    index('medicine_batch_hospital_id_idx').on(table.hospitalId),
    index('medicine_batch_medicine_expiry_idx').on(
      table.medicineId,
      table.expiryDate,
    ),
    uniqueIndex('medicine_batch_medicine_number_unique').on(
      table.medicineId,
      table.batchNumber,
    ),
    check('medicine_batch_quantity_non_negative', sql`${table.quantity} >= 0`),
    check(
      'medicine_batch_expiry_after_manufacture',
      sql`${table.expiryDate} > ${table.manufactureDate}`,
    ),
  ],
);

export const prescription = pgTable(
  'prescription',
  {
    id: text('id').primaryKey(),
    hospitalId: text('hospital_id')
      .notNull()
      .references(() => hospital.id, { onDelete: 'restrict' }),
    recordId: text('record_id')
      .notNull()
      .references(() => medicalRecord.id, { onDelete: 'restrict' }),
    doctorId: text('doctor_id')
      .notNull()
      .references(() => doctor.id, { onDelete: 'restrict' }),
    patientId: text('patient_id')
      .notNull()
      .references(() => patient.id, { onDelete: 'restrict' }),
    issuedById: text('issued_by_id')
      .notNull()
      .references(() => user.id, { onDelete: 'restrict' }),
    status: prescriptionStatus('status').default('issued').notNull(),
    verifiedById: text('verified_by_id').references(() => user.id, {
      onDelete: 'set null',
    }),
    verifiedAt: timestamp('verified_at', { withTimezone: true }),
    dispensedById: text('dispensed_by_id').references(() => user.id, {
      onDelete: 'set null',
    }),
    dispensedAt: timestamp('dispensed_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    index('prescription_hospital_id_idx').on(table.hospitalId),
    index('prescription_record_id_idx').on(table.recordId),
    index('prescription_status_idx').on(table.status),
  ],
);

export const prescriptionItem = pgTable(
  'prescription_item',
  {
    id: text('id').primaryKey(),
    hospitalId: text('hospital_id')
      .notNull()
      .references(() => hospital.id, { onDelete: 'restrict' }),
    prescriptionId: text('prescription_id')
      .notNull()
      .references(() => prescription.id, { onDelete: 'cascade' }),
    medicineId: text('medicine_id')
      .notNull()
      .references(() => medicine.id, { onDelete: 'restrict' }),
    medicineName: text('medicine_name').notNull(),
    form: text('form').notNull(),
    dosage: text('dosage').notNull(),
    frequency: text('frequency').notNull(),
    durationDays: integer('duration_days').notNull(),
    instructions: text('instructions'),
    quantity: integer('quantity').notNull(),
    position: integer('position').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index('prescription_item_prescription_id_idx').on(table.prescriptionId),
    uniqueIndex('prescription_item_position_unique').on(
      table.prescriptionId,
      table.position,
    ),
    check('prescription_item_quantity_positive', sql`${table.quantity} > 0`),
    check(
      'prescription_item_duration_positive',
      sql`${table.durationDays} > 0`,
    ),
  ],
);

export const dispensingAllocation = pgTable(
  'dispensing_allocation',
  {
    id: text('id').primaryKey(),
    hospitalId: text('hospital_id')
      .notNull()
      .references(() => hospital.id, { onDelete: 'restrict' }),
    prescriptionId: text('prescription_id')
      .notNull()
      .references(() => prescription.id, { onDelete: 'restrict' }),
    batchId: text('batch_id')
      .notNull()
      .references(() => medicineBatch.id, { onDelete: 'restrict' }),
    quantity: integer('quantity').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index('dispensing_allocation_prescription_idx').on(table.prescriptionId),
    check(
      'dispensing_allocation_quantity_positive',
      sql`${table.quantity} > 0`,
    ),
  ],
);
