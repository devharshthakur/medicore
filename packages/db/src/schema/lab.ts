import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  doublePrecision,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

import { user } from './auth';
import { doctor, medicalRecord, patient } from './clinical';
import { labOrderStatus } from './enums';
import { hospital } from './organization';

export const labTest = pgTable(
  'lab_test',
  {
    id: text('id').primaryKey(),
    hospitalId: text('hospital_id')
      .notNull()
      .references(() => hospital.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    code: text('code').notNull(),
    unit: text('unit').notNull(),
    referenceMinMale: doublePrecision('reference_min_male'),
    referenceMaxMale: doublePrecision('reference_max_male'),
    referenceMinFemale: doublePrecision('reference_min_female'),
    referenceMaxFemale: doublePrecision('reference_max_female'),
    priceMinor: integer('price_minor').default(0).notNull(),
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
    index('lab_test_hospital_id_idx').on(table.hospitalId),
    uniqueIndex('lab_test_hospital_code_unique').on(
      table.hospitalId,
      table.code,
    ),
    check('lab_test_price_non_negative', sql`${table.priceMinor} >= 0`),
    check(
      'lab_test_male_range_order',
      sql`${table.referenceMinMale} is null or ${table.referenceMaxMale} is null or ${table.referenceMinMale} <= ${table.referenceMaxMale}`,
    ),
    check(
      'lab_test_female_range_order',
      sql`${table.referenceMinFemale} is null or ${table.referenceMaxFemale} is null or ${table.referenceMinFemale} <= ${table.referenceMaxFemale}`,
    ),
  ],
);

export const labOrder = pgTable(
  'lab_order',
  {
    id: text('id').primaryKey(),
    hospitalId: text('hospital_id')
      .notNull()
      .references(() => hospital.id, { onDelete: 'restrict' }),
    recordId: text('record_id')
      .notNull()
      .references(() => medicalRecord.id, { onDelete: 'restrict' }),
    patientId: text('patient_id')
      .notNull()
      .references(() => patient.id, { onDelete: 'restrict' }),
    doctorId: text('doctor_id')
      .notNull()
      .references(() => doctor.id, { onDelete: 'restrict' }),
    orderedById: text('ordered_by_id')
      .notNull()
      .references(() => user.id, { onDelete: 'restrict' }),
    status: labOrderStatus('status').default('ordered').notNull(),
    receivedById: text('received_by_id').references(() => user.id, {
      onDelete: 'set null',
    }),
    receivedAt: timestamp('received_at', { withTimezone: true }),
    resultById: text('result_by_id').references(() => user.id, {
      onDelete: 'set null',
    }),
    resultAt: timestamp('result_at', { withTimezone: true }),
    approvedById: text('approved_by_id').references(() => user.id, {
      onDelete: 'set null',
    }),
    approvedAt: timestamp('approved_at', { withTimezone: true }),
    rejectionNote: text('rejection_note'),
    reportObjectKey: text('report_object_key'),
    reportFileName: text('report_file_name'),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    index('lab_order_hospital_id_idx').on(table.hospitalId),
    index('lab_order_record_id_idx').on(table.recordId),
    index('lab_order_status_idx').on(table.status),
  ],
);

export const labOrderItem = pgTable(
  'lab_order_item',
  {
    id: text('id').primaryKey(),
    hospitalId: text('hospital_id')
      .notNull()
      .references(() => hospital.id, { onDelete: 'restrict' }),
    orderId: text('order_id')
      .notNull()
      .references(() => labOrder.id, { onDelete: 'cascade' }),
    testId: text('test_id')
      .notNull()
      .references(() => labTest.id, { onDelete: 'restrict' }),
    testName: text('test_name').notNull(),
    unit: text('unit').notNull(),
    referenceMinMale: doublePrecision('reference_min_male'),
    referenceMaxMale: doublePrecision('reference_max_male'),
    referenceMinFemale: doublePrecision('reference_min_female'),
    referenceMaxFemale: doublePrecision('reference_max_female'),
    priceMinor: integer('price_minor').default(0).notNull(),
    resultValue: doublePrecision('result_value'),
    resultFlag: text('result_flag'),
    resultNote: text('result_note'),
    position: integer('position').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index('lab_order_item_order_id_idx').on(table.orderId),
    uniqueIndex('lab_order_item_position_unique').on(
      table.orderId,
      table.position,
    ),
  ],
);
