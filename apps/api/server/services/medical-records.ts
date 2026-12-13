import { randomUUID } from 'node:crypto';

import { db, schema, writeAudit } from '@medcore/db';
import type { CreateMedicalRecordEntryInput } from '@medcore/shared/schemas';
import type {
  MedicalRecordDto,
  MedicalRecordEntryDto,
  MedicalRecordsResponse,
} from '@medcore/shared/types';
import { and, asc, desc, eq, inArray, isNull } from 'drizzle-orm';

import { AppError } from '#utils/app-error.ts';
import { decryptMedicalNote, encryptMedicalNote } from '#utils/note-crypto.ts';
import { requirePermission } from '#utils/permissions.ts';
import type { AuthContext, RequestMeta } from '#utils/session.ts';

function notFound(message: string): never {
  throw new AppError({
    status: 404,
    code: 'NOT_FOUND',
    message,
  });
}

export async function startEncounter(
  actor: AuthContext,
  appointmentId: string,
  meta: RequestMeta,
) {
  requirePermission(actor, 'encounters.start');

  if (!actor.user.hospitalId) {
    throw new AppError({
      status: 403,
      code: 'FORBIDDEN',
      message: 'Forbidden',
    });
  }

  return db.transaction(async (tx) => {
    const [appointment] = await tx
      .select()
      .from(schema.appointment)
      .where(
        and(
          eq(schema.appointment.id, appointmentId),
          eq(schema.appointment.hospitalId, actor.user.hospitalId!),
          isNull(schema.appointment.deletedAt),
        ),
      )
      .limit(1)
      .for('update');

    if (!appointment) {
      notFound('Appointment not found');
    }

    const [doctor] = await tx
      .select({ id: schema.doctor.id, userId: schema.doctor.userId })
      .from(schema.doctor)
      .where(
        and(
          eq(schema.doctor.id, appointment.doctorId),
          isNull(schema.doctor.deletedAt),
        ),
      )
      .limit(1);

    if (!doctor || doctor.userId !== actor.user.id) {
      throw new AppError({
        status: 403,
        code: 'FORBIDDEN',
        message: 'Only the assigned doctor can start this encounter',
      });
    }

    if (appointment.status !== 'confirmed') {
      throw new AppError({
        status: 409,
        code: 'CONFLICT',
        message: 'Only a confirmed appointment can start an encounter',
      });
    }

    const [record] = await tx
      .insert(schema.medicalRecord)
      .values({
        id: randomUUID(),
        hospitalId: appointment.hospitalId,
        appointmentId: appointment.id,
        patientId: appointment.patientId,
        doctorId: appointment.doctorId,
      })
      .returning();

    const [updated] = await tx
      .update(schema.appointment)
      .set({ status: 'in_progress' })
      .where(eq(schema.appointment.id, appointment.id))
      .returning();

    await writeAudit(
      {
        actorId: actor.user.id,
        hospitalId: appointment.hospitalId,
        action: 'encounter.start',
        entityType: 'medical_record',
        entityId: record!.id,
        ...meta,
        metadata: { appointmentId: appointment.id },
      },
      tx,
    );

    return updated!;
  });
}

export async function createMedicalRecordEntry(
  actor: AuthContext,
  recordId: string,
  input: CreateMedicalRecordEntryInput,
  meta: RequestMeta,
): Promise<MedicalRecordEntryDto> {
  requirePermission(actor, 'medical-records.note.create');

  if (!actor.user.hospitalId) {
    throw new AppError({
      status: 403,
      code: 'FORBIDDEN',
      message: 'Forbidden',
    });
  }

  return db.transaction(async (tx) => {
    const [record] = await tx
      .select()
      .from(schema.medicalRecord)
      .where(
        and(
          eq(schema.medicalRecord.id, recordId),
          eq(schema.medicalRecord.hospitalId, actor.user.hospitalId!),
        ),
      )
      .limit(1)
      .for('share');

    if (!record) {
      notFound('Medical record not found');
    }

    const [doctor] = await tx
      .select({ id: schema.doctor.id, userId: schema.doctor.userId })
      .from(schema.doctor)
      .where(
        and(
          eq(schema.doctor.id, record.doctorId),
          isNull(schema.doctor.deletedAt),
        ),
      )
      .limit(1);

    if (!doctor || doctor.userId !== actor.user.id) {
      throw new AppError({
        status: 403,
        code: 'FORBIDDEN',
        message: 'Only the assigned doctor can add notes to this record',
      });
    }

    const [appointment] = await tx
      .select({
        id: schema.appointment.id,
        status: schema.appointment.status,
      })
      .from(schema.appointment)
      .where(
        and(
          eq(schema.appointment.id, record.appointmentId),
          isNull(schema.appointment.deletedAt),
        ),
      )
      .limit(1)
      .for('update');

    if (!appointment || appointment.status !== 'in_progress') {
      throw new AppError({
        status: 409,
        code: 'CONFLICT',
        message: 'Notes can only be added while the encounter is in progress',
      });
    }

    const [entry] = await tx
      .insert(schema.medicalRecordEntry)
      .values({
        id: randomUUID(),
        hospitalId: record.hospitalId,
        recordId: record.id,
        authorId: actor.user.id,
        contentCiphertext: encryptMedicalNote(input.content),
      })
      .returning();

    await writeAudit(
      {
        actorId: actor.user.id,
        hospitalId: record.hospitalId,
        action: 'medical_record.entry.create',
        entityType: 'medical_record',
        entityId: record.id,
        ...meta,
        metadata: { entryId: entry!.id },
      },
      tx,
    );

    return {
      id: entry!.id,
      authorId: actor.user.id,
      authorName: actor.user.name,
      content: input.content,
      createdAt: entry!.createdAt,
    };
  });
}

export async function listPatientMedicalRecords(
  actor: AuthContext,
  patientId: string,
): Promise<MedicalRecordsResponse> {
  requirePermission(actor, 'medical-records.read');

  const conditions = [eq(schema.patient.id, patientId)];
  if (actor.user.role === 'patient') {
    conditions.push(eq(schema.patient.userId, actor.user.id));
  } else {
    if (!actor.user.hospitalId) {
      throw new AppError({
        status: 403,
        code: 'FORBIDDEN',
        message: 'Forbidden',
      });
    }
    conditions.push(eq(schema.patient.hospitalId, actor.user.hospitalId));
  }

  const [patient] = await db
    .select({ id: schema.patient.id })
    .from(schema.patient)
    .where(and(...conditions))
    .limit(1);

  if (!patient) {
    notFound('Patient not found');
  }

  const records = await db
    .select({
      id: schema.medicalRecord.id,
      appointmentId: schema.medicalRecord.appointmentId,
      patientId: schema.medicalRecord.patientId,
      doctorId: schema.medicalRecord.doctorId,
      doctorName: schema.user.name,
      appointmentStartsAt: schema.appointment.startsAt,
      appointmentStatus: schema.appointment.status,
      createdAt: schema.medicalRecord.createdAt,
    })
    .from(schema.medicalRecord)
    .innerJoin(
      schema.doctor,
      eq(schema.medicalRecord.doctorId, schema.doctor.id),
    )
    .innerJoin(schema.user, eq(schema.doctor.userId, schema.user.id))
    .innerJoin(
      schema.appointment,
      eq(schema.medicalRecord.appointmentId, schema.appointment.id),
    )
    .where(eq(schema.medicalRecord.patientId, patient.id))
    .orderBy(desc(schema.appointment.startsAt));

  const recordIds = records.map((record) => record.id);
  const entriesByRecord = new Map<string, MedicalRecordEntryDto[]>();

  if (recordIds.length > 0) {
    const entries = await db
      .select({
        id: schema.medicalRecordEntry.id,
        recordId: schema.medicalRecordEntry.recordId,
        authorId: schema.medicalRecordEntry.authorId,
        authorName: schema.user.name,
        contentCiphertext: schema.medicalRecordEntry.contentCiphertext,
        createdAt: schema.medicalRecordEntry.createdAt,
      })
      .from(schema.medicalRecordEntry)
      .innerJoin(
        schema.user,
        eq(schema.medicalRecordEntry.authorId, schema.user.id),
      )
      .where(inArray(schema.medicalRecordEntry.recordId, recordIds))
      .orderBy(asc(schema.medicalRecordEntry.createdAt));

    for (const entry of entries) {
      const list = entriesByRecord.get(entry.recordId) ?? [];
      list.push({
        id: entry.id,
        authorId: entry.authorId,
        authorName: entry.authorName,
        content: decryptMedicalNote(entry.contentCiphertext),
        createdAt: entry.createdAt,
      });
      entriesByRecord.set(entry.recordId, list);
    }
  }

  return {
    patientId: patient.id,
    records: records.map((record): MedicalRecordDto => ({
      id: record.id,
      appointmentId: record.appointmentId,
      patientId: record.patientId,
      doctorId: record.doctorId,
      doctorName: record.doctorName,
      appointmentStartsAt: record.appointmentStartsAt,
      appointmentStatus: record.appointmentStatus,
      entries: entriesByRecord.get(record.id) ?? [],
      createdAt: record.createdAt,
    })),
  };
}
