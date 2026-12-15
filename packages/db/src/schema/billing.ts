import { sql } from 'drizzle-orm';
import {
  check,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

import { user } from './auth';
import { appointment, patient } from './clinical';
import { insuranceClaimStatus, invoiceStatus } from './enums';
import { hospital } from './organization';

export const invoice = pgTable(
  'invoice',
  {
    id: text('id').primaryKey(),
    hospitalId: text('hospital_id')
      .notNull()
      .references(() => hospital.id, { onDelete: 'restrict' }),
    appointmentId: text('appointment_id')
      .notNull()
      .references(() => appointment.id, { onDelete: 'restrict' }),
    patientId: text('patient_id')
      .notNull()
      .references(() => patient.id, { onDelete: 'restrict' }),
    currency: text('currency').default('INR').notNull(),
    status: invoiceStatus('status').default('draft').notNull(),
    totalMinor: integer('total_minor').default(0).notNull(),
    finalizedAt: timestamp('finalized_at', { withTimezone: true }),
    finalizedById: text('finalized_by_id').references(() => user.id, {
      onDelete: 'restrict',
    }),
    paidAt: timestamp('paid_at', { withTimezone: true }),
    paidById: text('paid_by_id').references(() => user.id, {
      onDelete: 'restrict',
    }),
    receiptSentAt: timestamp('receipt_sent_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    uniqueIndex('invoice_appointment_unique').on(table.appointmentId),
    index('invoice_hospital_id_idx').on(table.hospitalId),
    index('invoice_patient_id_idx').on(table.patientId),
    index('invoice_status_idx').on(table.status),
    check('invoice_total_minor_non_negative', sql`${table.totalMinor} >= 0`),
  ],
);

export const invoiceItem = pgTable(
  'invoice_item',
  {
    id: text('id').primaryKey(),
    hospitalId: text('hospital_id')
      .notNull()
      .references(() => hospital.id, { onDelete: 'restrict' }),
    invoiceId: text('invoice_id')
      .notNull()
      .references(() => invoice.id, { onDelete: 'restrict' }),
    description: text('description').notNull(),
    sourceType: text('source_type').default('manual').notNull(),
    sourceId: text('source_id'),
    quantity: integer('quantity').notNull(),
    unitPriceMinor: integer('unit_price_minor').notNull(),
    amountMinor: integer('amount_minor').notNull(),
    position: integer('position').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index('invoice_item_hospital_id_idx').on(table.hospitalId),
    uniqueIndex('invoice_item_position_unique').on(
      table.invoiceId,
      table.position,
    ),
    check('invoice_item_quantity_positive', sql`${table.quantity} > 0`),
    check(
      'invoice_item_unit_price_non_negative',
      sql`${table.unitPriceMinor} >= 0`,
    ),
    check(
      'invoice_item_amount_matches',
      sql`${table.amountMinor} = ${table.quantity} * ${table.unitPriceMinor}`,
    ),
  ],
);

export const insuranceClaim = pgTable(
  'insurance_claim',
  {
    id: text('id').primaryKey(),
    hospitalId: text('hospital_id')
      .notNull()
      .references(() => hospital.id, { onDelete: 'restrict' }),
    invoiceId: text('invoice_id')
      .notNull()
      .references(() => invoice.id, { onDelete: 'restrict' }),
    insurerName: text('insurer_name').notNull(),
    policyNumber: text('policy_number').notNull(),
    claimReference: text('claim_reference'),
    claimedAmountMinor: integer('claimed_amount_minor').notNull(),
    approvedAmountMinor: integer('approved_amount_minor'),
    status: insuranceClaimStatus('status').default('submitted').notNull(),
    notes: text('notes'),
    submittedById: text('submitted_by_id')
      .notNull()
      .references(() => user.id, { onDelete: 'restrict' }),
    decidedById: text('decided_by_id').references(() => user.id, {
      onDelete: 'set null',
    }),
    decidedAt: timestamp('decided_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    index('insurance_claim_hospital_id_idx').on(table.hospitalId),
    index('insurance_claim_invoice_id_idx').on(table.invoiceId),
    index('insurance_claim_status_idx').on(table.status),
    check(
      'insurance_claim_amounts_non_negative',
      sql`${table.claimedAmountMinor} >= 0 and (${table.approvedAmountMinor} is null or ${table.approvedAmountMinor} >= 0)`,
    ),
  ],
);
