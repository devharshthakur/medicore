import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  doublePrecision,
  index,
  integer,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

import { user } from './auth';
import { appointmentStatus, bloodGroup, patientGender } from './enums';
import { hospital } from './organization';

export const address = pgTable(
  'address',
  {
    id: text('id').primaryKey(),
    hospitalId: text('hospital_id')
      .notNull()
      .references(() => hospital.id, { onDelete: 'cascade' }),
    line1: text('line1').notNull(),
    line2: text('line2'),
    city: text('city').notNull(),
    state: text('state').notNull(),
    postalCode: text('postal_code').notNull(),
    country: text('country').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [index('address_hospital_id_idx').on(table.hospitalId)],
);

export const department = pgTable(
  'department',
  {
    id: text('id').primaryKey(),
    hospitalId: text('hospital_id')
      .notNull()
      .references(() => hospital.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    code: text('code'),
    description: text('description'),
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
    index('department_hospital_id_idx').on(table.hospitalId),
    uniqueIndex('department_hospital_name_unique').on(
      table.hospitalId,
      table.name,
    ),
  ],
);

export const doctor = pgTable(
  'doctor',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .unique()
      .references(() => user.id, { onDelete: 'cascade' }),
    hospitalId: text('hospital_id')
      .notNull()
      .references(() => hospital.id, { onDelete: 'cascade' }),
    specialisation: text('specialisation').notNull(),
    licenseNumber: text('license_number').notNull(),
    qualification: text('qualification'),
    experienceYears: integer('experience_years'),
    consultationFeeCents: integer('consultation_fee_cents')
      .default(0)
      .notNull(),
    phone: text('phone'),
    bio: text('bio'),
    signatureObjectKey: text('signature_object_key'),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    index('doctor_hospital_id_idx').on(table.hospitalId),
    index('doctor_specialisation_idx').on(table.specialisation),
    index('doctor_deleted_at_idx').on(table.deletedAt),
    uniqueIndex('doctor_hospital_license_unique')
      .on(table.hospitalId, table.licenseNumber)
      .where(sql`${table.deletedAt} is null`),
    check(
      'doctor_consultation_fee_non_negative',
      sql`${table.consultationFeeCents} >= 0`,
    ),
  ],
);

export const doctorDepartment = pgTable(
  'doctor_department',
  {
    doctorId: text('doctor_id')
      .notNull()
      .references(() => doctor.id, { onDelete: 'cascade' }),
    departmentId: text('department_id')
      .notNull()
      .references(() => department.id, { onDelete: 'cascade' }),
    hospitalId: text('hospital_id')
      .notNull()
      .references(() => hospital.id, { onDelete: 'cascade' }),
    isPrimary: boolean('is_primary').default(false).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    primaryKey({
      name: 'doctor_department_pk',
      columns: [table.doctorId, table.departmentId],
    }),
    index('doctor_department_hospital_id_idx').on(table.hospitalId),
    index('doctor_department_department_id_idx').on(table.departmentId),
  ],
);

export const doctorAvailability = pgTable(
  'doctor_availability',
  {
    id: text('id').primaryKey(),
    hospitalId: text('hospital_id')
      .notNull()
      .references(() => hospital.id, { onDelete: 'cascade' }),
    doctorId: text('doctor_id')
      .notNull()
      .references(() => doctor.id, { onDelete: 'cascade' }),
    departmentId: text('department_id')
      .notNull()
      .references(() => department.id, { onDelete: 'cascade' }),
    dayOfWeek: integer('day_of_week').notNull(),
    startTime: text('start_time').notNull(),
    endTime: text('end_time').notNull(),
    slotDurationMinutes: integer('slot_duration_minutes').default(30).notNull(),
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
    index('doctor_availability_hospital_id_idx').on(table.hospitalId),
    index('doctor_availability_doctor_day_idx').on(
      table.doctorId,
      table.dayOfWeek,
    ),
    index('doctor_availability_department_id_idx').on(table.departmentId),
    check(
      'doctor_availability_day_range',
      sql`${table.dayOfWeek} >= 0 and ${table.dayOfWeek} <= 6`,
    ),
    check(
      'doctor_availability_slot_duration_range',
      sql`${table.slotDurationMinutes} >= 10 and ${table.slotDurationMinutes} <= 120`,
    ),
    check(
      'doctor_availability_time_order',
      sql`${table.startTime} < ${table.endTime}`,
    ),
  ],
);

export const patient = pgTable(
  'patient',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .unique()
      .references(() => user.id, { onDelete: 'cascade' }),
    hospitalId: text('hospital_id')
      .notNull()
      .references(() => hospital.id, { onDelete: 'cascade' }),
    mrn: text('mrn').notNull(),
    dateOfBirth: text('date_of_birth').notNull(),
    gender: patientGender('gender').notNull(),
    bloodGroup: bloodGroup('blood_group'),
    phone: text('phone'),
    emergencyContactName: text('emergency_contact_name'),
    emergencyContactPhone: text('emergency_contact_phone'),
    emergencyContactRelation: text('emergency_contact_relation'),
    addressId: text('address_id').references(() => address.id, {
      onDelete: 'set null',
    }),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    index('patient_hospital_id_idx').on(table.hospitalId),
    index('patient_address_id_idx').on(table.addressId),
    index('patient_deleted_at_idx').on(table.deletedAt),
    uniqueIndex('patient_hospital_mrn_unique').on(table.hospitalId, table.mrn),
  ],
);

export const appointment = pgTable(
  'appointment',
  {
    id: text('id').primaryKey(),
    hospitalId: text('hospital_id')
      .notNull()
      .references(() => hospital.id),
    patientId: text('patient_id')
      .notNull()
      .references(() => patient.id),
    doctorId: text('doctor_id')
      .notNull()
      .references(() => doctor.id),
    departmentId: text('department_id')
      .notNull()
      .references(() => department.id),
    startsAt: timestamp('starts_at', { withTimezone: true }).notNull(),
    endsAt: timestamp('ends_at', { withTimezone: true }).notNull(),
    status: appointmentStatus('status').default('pending').notNull(),
    isEmergency: boolean('is_emergency').default(false).notNull(),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    index('appointment_hospital_id_idx').on(table.hospitalId),
    index('appointment_patient_start_idx').on(table.patientId, table.startsAt),
    index('appointment_doctor_start_idx').on(table.doctorId, table.startsAt),
    index('appointment_department_id_idx').on(table.departmentId),
    check('appointment_time_order', sql`${table.startsAt} < ${table.endsAt}`),
  ],
);

export const medicalRecord = pgTable(
  'medical_record',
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
    doctorId: text('doctor_id')
      .notNull()
      .references(() => doctor.id, { onDelete: 'restrict' }),
    chiefComplaint: text('chief_complaint'),
    systolicBp: integer('systolic_bp'),
    diastolicBp: integer('diastolic_bp'),
    pulse: integer('pulse'),
    temperatureC: doublePrecision('temperature_c'),
    spo2: integer('spo2'),
    heightCm: integer('height_cm'),
    weightKg: doublePrecision('weight_kg'),
    bmi: doublePrecision('bmi'),
    diagnosisCode: text('diagnosis_code'),
    clinicalCiphertext: text('clinical_ciphertext'),
    clinicalUpdatedById: text('clinical_updated_by_id').references(
      () => user.id,
      { onDelete: 'set null' },
    ),
    clinicalUpdatedAt: timestamp('clinical_updated_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    check(
      'medical_record_bp_order',
      sql`${table.systolicBp} is null or ${table.diastolicBp} is null or ${table.systolicBp} > ${table.diastolicBp}`,
    ),
    check(
      'medical_record_spo2_range',
      sql`${table.spo2} is null or (${table.spo2} >= 0 and ${table.spo2} <= 100)`,
    ),
    uniqueIndex('medical_record_appointment_unique').on(table.appointmentId),
    index('medical_record_hospital_id_idx').on(table.hospitalId),
    index('medical_record_patient_id_idx').on(table.patientId),
    index('medical_record_doctor_id_idx').on(table.doctorId),
  ],
);

export const medicalRecordEntry = pgTable(
  'medical_record_entry',
  {
    id: text('id').primaryKey(),
    hospitalId: text('hospital_id')
      .notNull()
      .references(() => hospital.id, { onDelete: 'restrict' }),
    recordId: text('record_id')
      .notNull()
      .references(() => medicalRecord.id, { onDelete: 'restrict' }),
    authorId: text('author_id')
      .notNull()
      .references(() => user.id, { onDelete: 'restrict' }),
    contentCiphertext: text('content_ciphertext').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index('medical_record_entry_hospital_id_idx').on(table.hospitalId),
    index('medical_record_entry_record_id_idx').on(table.recordId),
    index('medical_record_entry_author_id_idx').on(table.authorId),
  ],
);

export const medicalRecordAttachment = pgTable(
  'medical_record_attachment',
  {
    id: text('id').primaryKey(),
    hospitalId: text('hospital_id')
      .notNull()
      .references(() => hospital.id, { onDelete: 'restrict' }),
    recordId: text('record_id')
      .notNull()
      .references(() => medicalRecord.id, { onDelete: 'restrict' }),
    uploadedById: text('uploaded_by_id')
      .notNull()
      .references(() => user.id, { onDelete: 'restrict' }),
    objectKey: text('object_key').notNull(),
    fileName: text('file_name').notNull(),
    contentType: text('content_type').notNull(),
    sizeBytes: integer('size_bytes').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index('medical_record_attachment_hospital_id_idx').on(table.hospitalId),
    index('medical_record_attachment_record_id_idx').on(table.recordId),
    check(
      'medical_record_attachment_size_positive',
      sql`${table.sizeBytes} > 0`,
    ),
  ],
);
