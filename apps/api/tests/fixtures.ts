import { randomUUID } from 'node:crypto';

import type { AuthContext } from '../server/utils/session.ts';

export const meta = { ipAddress: '127.0.0.1', userAgent: 'vitest' };

type DbModule = typeof import('@medcore/db');
let dbModulePromise: Promise<DbModule> | undefined;

export function loadDb(): Promise<DbModule> {
  dbModulePromise ??= import('@medcore/db');
  return dbModulePromise;
}

export interface World {
  hospitalId: string;
  departmentId: string;
  doctorId: string;
  patientId: string;
  doctorActor: AuthContext;
  patientActor: AuthContext;
  receptionistActor: AuthContext;
  pharmacistActor: AuthContext;
  cleanup: () => Promise<void>;
}

export async function makeHospital(): Promise<string> {
  const { db, schema } = await loadDb();
  const id = randomUUID();
  await db.insert(schema.organization).values({
    id,
    name: `Test Hospital ${id.slice(0, 8)}`,
    slug: `test-${id}`,
  });
  await db.insert(schema.hospital).values({
    id,
    status: 'verified',
    timeZone: 'Asia/Kolkata',
  });
  return id;
}

async function makeUser(
  hospitalId: string,
  role: 'doctor' | 'patient' | 'receptionist' | 'pharmacist' | 'nurse',
): Promise<AuthContext['user']> {
  const { db, schema } = await loadDb();
  const id = randomUUID();
  const [row] = await db
    .insert(schema.user)
    .values({
      id,
      name: `Test ${role} ${id.slice(0, 6)}`,
      email: `${role}-${id}@medcore-test.local`,
      emailVerified: true,
      role,
      hospitalId,
    })
    .returning();
  return row!;
}

function actor(user: AuthContext['user']): AuthContext {
  return {
    user,
    session: { id: `test-session-${user.id}` } as AuthContext['session'],
  };
}

export async function makeWorld(): Promise<World> {
  const { db, schema } = await loadDb();
  const hospitalId = await makeHospital();

  const departmentId = randomUUID();
  await db.insert(schema.department).values({
    id: departmentId,
    hospitalId,
    name: 'General',
    code: 'GEN',
  });

  const doctorUser = await makeUser(hospitalId, 'doctor');
  const doctorId = randomUUID();
  await db.insert(schema.doctor).values({
    id: doctorId,
    userId: doctorUser.id,
    hospitalId,
    specialisation: 'General Medicine',
    licenseNumber: `LIC-${randomUUID().slice(0, 8)}`,
    consultationFeeCents: 50000,
  });
  await db.insert(schema.doctorDepartment).values({
    doctorId,
    departmentId,
    hospitalId,
    isPrimary: true,
  });
  for (let day = 0; day <= 6; day += 1) {
    await db.insert(schema.doctorAvailability).values({
      id: randomUUID(),
      hospitalId,
      doctorId,
      departmentId,
      dayOfWeek: day,
      startTime: '09:00',
      endTime: '17:00',
      slotDurationMinutes: 30,
    });
  }

  const patientUser = await makeUser(hospitalId, 'patient');
  const patientId = randomUUID();
  await db.insert(schema.patient).values({
    id: patientId,
    userId: patientUser.id,
    hospitalId,
    mrn: `MRN-${randomUUID().slice(0, 8)}`,
    dateOfBirth: '1990-01-01',
    gender: 'female',
  });

  const receptionistUser = await makeUser(hospitalId, 'receptionist');
  const pharmacistUser = await makeUser(hospitalId, 'pharmacist');

  return {
    hospitalId,
    departmentId,
    doctorId,
    patientId,
    doctorActor: actor(doctorUser),
    patientActor: actor(patientUser),
    receptionistActor: actor(receptionistUser),
    pharmacistActor: actor(pharmacistUser),
    cleanup: () => cleanupHospital(hospitalId),
  };
}

export async function cleanupHospital(hospitalId: string): Promise<void> {
  const { db, schema } = await loadDb();
  const { eq } = await import('drizzle-orm');

  const byHospital: Array<[unknown, unknown]> = [
    [schema.auditLog, schema.auditLog.hospitalId],
    [schema.notification, schema.notification.hospitalId],
    [schema.insuranceClaim, schema.insuranceClaim.hospitalId],
    [schema.invoiceItem, schema.invoiceItem.hospitalId],
    [schema.invoice, schema.invoice.hospitalId],
    [schema.dispensingAllocation, schema.dispensingAllocation.hospitalId],
    [schema.prescriptionItem, schema.prescriptionItem.hospitalId],
    [schema.prescription, schema.prescription.hospitalId],
    [schema.labOrderItem, schema.labOrderItem.hospitalId],
    [schema.labOrder, schema.labOrder.hospitalId],
    [schema.labTest, schema.labTest.hospitalId],
    [schema.medicalRecordAttachment, schema.medicalRecordAttachment.hospitalId],
    [schema.medicalRecordEntry, schema.medicalRecordEntry.hospitalId],
    [schema.medicalRecord, schema.medicalRecord.hospitalId],
    [schema.bedAssignment, schema.bedAssignment.hospitalId],
    [schema.hospitalBed, schema.hospitalBed.hospitalId],
    [schema.hospitalRoom, schema.hospitalRoom.hospitalId],
    [schema.appointment, schema.appointment.hospitalId],
    [schema.doctorAvailability, schema.doctorAvailability.hospitalId],
    [schema.doctorDepartment, schema.doctorDepartment.hospitalId],
    [schema.doctor, schema.doctor.hospitalId],
    [schema.patient, schema.patient.hospitalId],
    [schema.medicineBatch, schema.medicineBatch.hospitalId],
    [schema.medicine, schema.medicine.hospitalId],
    [schema.department, schema.department.hospitalId],
    [schema.session, undefined],
    [schema.user, schema.user.hospitalId],
    [schema.hospital, schema.hospital.id],
    [schema.organization, schema.organization.id],
  ];

  const errors: string[] = [];
  for (const [table, column] of byHospital) {
    try {
      if (column) {
        // Refresh-token families cascade from sessions/users.
        await db.delete(table as never).where(eq(column as never, hospitalId));
      }
    } catch (error) {
      errors.push(error instanceof Error ? error.message : String(error));
    }
  }
  if (errors.length > 0) {
    throw new Error(`Cleanup left rows behind: ${errors.join('; ')}`);
  }
}

export function tomorrowDate(): string {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString().slice(0, 10);
}
