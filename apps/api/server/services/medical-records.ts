import { randomUUID } from 'node:crypto';

import { db, schema, writeAudit } from '@medcore/db';
import type {
  CreateMedicalRecordEntryInput,
  UpdateMedicalRecordClinicalInput,
} from '@medcore/shared/schemas';
import type {
  FamilyHistoryDto,
  MedicalRecordAttachmentDto,
  MedicalRecordDto,
  MedicalRecordEntryDto,
  MedicalRecordsResponse,
  VaccinationDto,
} from '@medcore/shared/types';
import { and, asc, desc, eq, exists, inArray, isNull } from 'drizzle-orm';

import { AppError } from '#errors/app.ts';
import { decryptMedicalNote, encryptMedicalNote } from '#utils/note-crypto.ts';
import { requirePermission } from '#utils/permissions.ts';
import type { AuthContext, RequestMeta } from '#utils/session.ts';
import { getObject, putObject, validateUploadFile } from '#utils/storage.ts';

interface SensitiveClinical {
  diagnosis: string | null;
  treatmentPlan: string | null;
  allergies: string[];
  adverseReactions: string[];
  medicationHistory: string[];
  familyHistory: FamilyHistoryDto | null;
  vaccinations: VaccinationDto[];
}

const emptySensitiveClinical: SensitiveClinical = {
  diagnosis: null,
  treatmentPlan: null,
  allergies: [],
  adverseReactions: [],
  medicationHistory: [],
  familyHistory: null,
  vaccinations: [],
};

function parseSensitiveClinical(ciphertext: string | null): SensitiveClinical {
  if (!ciphertext) {
    return emptySensitiveClinical;
  }
  try {
    return {
      ...emptySensitiveClinical,
      ...(JSON.parse(
        decryptMedicalNote(ciphertext),
      ) as Partial<SensitiveClinical>),
    };
  } catch {
    return emptySensitiveClinical;
  }
}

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

async function authorizeClinicalWrite(
  actor: AuthContext,
  record: typeof schema.medicalRecord.$inferSelect,
) {
  const [appointment] = await db
    .select({ status: schema.appointment.status })
    .from(schema.appointment)
    .where(
      and(
        eq(schema.appointment.id, record.appointmentId),
        isNull(schema.appointment.deletedAt),
      ),
    )
    .limit(1);
  if (!appointment) {
    notFound('Medical record not found');
  }
  if (actor.user.role === 'doctor') {
    const [doctor] = await db
      .select({ userId: schema.doctor.userId })
      .from(schema.doctor)
      .where(
        and(
          eq(schema.doctor.id, record.doctorId),
          isNull(schema.doctor.deletedAt),
        ),
      )
      .limit(1);
    if (doctor?.userId !== actor.user.id) {
      throw new AppError({
        status: 403,
        code: 'FORBIDDEN',
        message: 'Only the assigned doctor can update this record',
      });
    }
    if (appointment.status !== 'in_progress') {
      throw new AppError({
        status: 409,
        code: 'CONFLICT',
        message: 'Clinical details can only be updated during the encounter',
      });
    }
    return;
  }
  if (
    actor.user.role !== 'nurse' ||
    !['confirmed', 'in_progress'].includes(appointment.status)
  ) {
    throw new AppError({
      status: 409,
      code: 'CONFLICT',
      message: 'Clinical details can only be updated during the encounter',
    });
  }
}

export async function updateMedicalRecordClinical(
  actor: AuthContext,
  recordId: string,
  input: UpdateMedicalRecordClinicalInput,
  meta: RequestMeta,
) {
  requirePermission(actor, 'medical-records.clinical.write');
  if (!actor.user.hospitalId && actor.user.role !== 'super-admin') {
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
          actor.user.hospitalId
            ? eq(schema.medicalRecord.hospitalId, actor.user.hospitalId)
            : undefined,
        ),
      )
      .limit(1)
      .for('update');
    if (!record) {
      notFound('Medical record not found');
    }

    await authorizeClinicalWrite(actor, record!);

    const heightCm =
      input.heightCm === undefined ? record!.heightCm : input.heightCm;
    const weightKg =
      input.weightKg === undefined ? record!.weightKg : input.weightKg;
    const bmi =
      heightCm && weightKg
        ? Math.round((weightKg / (heightCm / 100) ** 2) * 10) / 10
        : null;

    const sensitiveKeys = [
      'diagnosis',
      'treatmentPlan',
      'allergies',
      'adverseReactions',
      'medicationHistory',
      'familyHistory',
      'vaccinations',
    ] as const;
    let clinicalCiphertext = record!.clinicalCiphertext;
    if (sensitiveKeys.some((key) => input[key] !== undefined)) {
      const merged: SensitiveClinical = {
        ...parseSensitiveClinical(record!.clinicalCiphertext),
      };
      for (const key of sensitiveKeys) {
        if (input[key] !== undefined) {
          merged[key] = (input[key] ??
            (key === 'diagnosis' || key === 'treatmentPlan'
              ? null
              : key === 'familyHistory'
                ? null
                : [])) as never;
        }
      }
      clinicalCiphertext = encryptMedicalNote(JSON.stringify(merged));
    }

    const [updated] = await tx
      .update(schema.medicalRecord)
      .set({
        chiefComplaint:
          input.chiefComplaint === undefined
            ? record!.chiefComplaint
            : input.chiefComplaint,
        systolicBp:
          input.systolicBp === undefined
            ? record!.systolicBp
            : input.systolicBp,
        diastolicBp:
          input.diastolicBp === undefined
            ? record!.diastolicBp
            : input.diastolicBp,
        pulse: input.pulse === undefined ? record!.pulse : input.pulse,
        temperatureC:
          input.temperatureC === undefined
            ? record!.temperatureC
            : input.temperatureC,
        spo2: input.spo2 === undefined ? record!.spo2 : input.spo2,
        heightCm,
        weightKg,
        bmi,
        diagnosisCode:
          input.diagnosisCode === undefined
            ? record!.diagnosisCode
            : input.diagnosisCode,
        clinicalCiphertext,
        clinicalUpdatedById: actor.user.id,
        clinicalUpdatedAt: new Date(),
      })
      .where(eq(schema.medicalRecord.id, record!.id))
      .returning();

    await writeAudit(
      {
        actorId: actor.user.id,
        hospitalId: record!.hospitalId,
        action: 'medical_record.clinical.update',
        entityType: 'medical_record',
        entityId: record!.id,
        ...meta,
      },
      tx,
    );

    return updated!;
  });
}

export interface UploadedFileInput {
  name: string;
  type: string;
  size: number;
  data: Buffer;
}

export async function addMedicalRecordAttachment(
  actor: AuthContext,
  recordId: string,
  file: UploadedFileInput,
  meta: RequestMeta,
): Promise<MedicalRecordAttachmentDto> {
  requirePermission(actor, 'medical-records.attachment.write');
  const { extension } = validateUploadFile(file);

  const [record] = await db
    .select()
    .from(schema.medicalRecord)
    .where(
      and(
        eq(schema.medicalRecord.id, recordId),
        actor.user.hospitalId
          ? eq(schema.medicalRecord.hospitalId, actor.user.hospitalId)
          : undefined,
      ),
    )
    .limit(1);
  if (!record) {
    notFound('Medical record not found');
  }
  await authorizeClinicalWrite(actor, record!);

  const attachmentId = randomUUID();
  const objectKey = `records/${record!.hospitalId}/${record!.id}/${attachmentId}.${extension}`;
  await putObject(objectKey, file.data, file.type);

  return db.transaction(async (tx) => {
    const [row] = await tx
      .insert(schema.medicalRecordAttachment)
      .values({
        id: attachmentId,
        hospitalId: record!.hospitalId,
        recordId: record!.id,
        uploadedById: actor.user.id,
        objectKey,
        fileName: file.name.slice(0, 255),
        contentType: file.type,
        sizeBytes: file.size,
      })
      .returning();

    await writeAudit(
      {
        actorId: actor.user.id,
        hospitalId: record!.hospitalId,
        action: 'medical_record.attachment.create',
        entityType: 'medical_record',
        entityId: record!.id,
        ...meta,
        metadata: {
          attachmentId,
          contentType: file.type,
          sizeBytes: file.size,
        },
      },
      tx,
    );

    return {
      id: row!.id,
      fileName: row!.fileName,
      contentType: row!.contentType,
      sizeBytes: row!.sizeBytes,
      uploadedByName: actor.user.name,
      createdAt: row!.createdAt,
    };
  });
}

export async function downloadMedicalRecordAttachment(
  actor: AuthContext,
  recordId: string,
  attachmentId: string,
): Promise<{ data: Buffer; fileName: string; contentType: string }> {
  requirePermission(actor, 'medical-records.attachment.read');

  const conditions = [
    eq(schema.medicalRecord.id, recordId),
    eq(schema.medicalRecordAttachment.id, attachmentId),
  ];
  if (actor.user.role === 'patient') {
    conditions.push(
      exists(
        db
          .select({ id: schema.patient.id })
          .from(schema.patient)
          .where(
            and(
              eq(schema.patient.id, schema.medicalRecord.patientId),
              eq(schema.patient.userId, actor.user.id),
            ),
          ),
      ),
    );
  } else if (actor.user.hospitalId) {
    conditions.push(eq(schema.medicalRecord.hospitalId, actor.user.hospitalId));
  }

  const [row] = await db
    .select({
      objectKey: schema.medicalRecordAttachment.objectKey,
      fileName: schema.medicalRecordAttachment.fileName,
      contentType: schema.medicalRecordAttachment.contentType,
    })
    .from(schema.medicalRecordAttachment)
    .innerJoin(
      schema.medicalRecord,
      eq(schema.medicalRecordAttachment.recordId, schema.medicalRecord.id),
    )
    .where(and(...conditions))
    .limit(1);

  if (!row) {
    notFound('Attachment not found');
  }

  return {
    data: await getObject(row!.objectKey),
    fileName: row!.fileName,
    contentType: row!.contentType,
  };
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
      chiefComplaint: schema.medicalRecord.chiefComplaint,
      systolicBp: schema.medicalRecord.systolicBp,
      diastolicBp: schema.medicalRecord.diastolicBp,
      pulse: schema.medicalRecord.pulse,
      temperatureC: schema.medicalRecord.temperatureC,
      spo2: schema.medicalRecord.spo2,
      heightCm: schema.medicalRecord.heightCm,
      weightKg: schema.medicalRecord.weightKg,
      bmi: schema.medicalRecord.bmi,
      diagnosisCode: schema.medicalRecord.diagnosisCode,
      clinicalCiphertext: schema.medicalRecord.clinicalCiphertext,
      clinicalUpdatedAt: schema.medicalRecord.clinicalUpdatedAt,
      clinicalUpdatedByName: schema.medicalRecord.clinicalUpdatedById,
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

  const attachmentsByRecord = new Map<string, MedicalRecordAttachmentDto[]>();
  if (recordIds.length > 0) {
    const attachmentRows = await db
      .select({
        id: schema.medicalRecordAttachment.id,
        recordId: schema.medicalRecordAttachment.recordId,
        fileName: schema.medicalRecordAttachment.fileName,
        contentType: schema.medicalRecordAttachment.contentType,
        sizeBytes: schema.medicalRecordAttachment.sizeBytes,
        uploadedByName: schema.user.name,
        createdAt: schema.medicalRecordAttachment.createdAt,
      })
      .from(schema.medicalRecordAttachment)
      .innerJoin(
        schema.user,
        eq(schema.medicalRecordAttachment.uploadedById, schema.user.id),
      )
      .where(inArray(schema.medicalRecordAttachment.recordId, recordIds))
      .orderBy(asc(schema.medicalRecordAttachment.createdAt));

    for (const row of attachmentRows) {
      const list = attachmentsByRecord.get(row.recordId) ?? [];
      list.push({
        id: row.id,
        fileName: row.fileName,
        contentType: row.contentType,
        sizeBytes: row.sizeBytes,
        uploadedByName: row.uploadedByName,
        createdAt: row.createdAt,
      });
      attachmentsByRecord.set(row.recordId, list);
    }
  }

  const updaterIds = [
    ...new Set(
      records
        .map((record) => record.clinicalUpdatedByName)
        .filter((id): id is string => id !== null),
    ),
  ];
  const updaterNames = new Map<string, string>();
  if (updaterIds.length > 0) {
    const updaters = await db
      .select({ id: schema.user.id, name: schema.user.name })
      .from(schema.user)
      .where(inArray(schema.user.id, updaterIds));
    for (const updater of updaters) {
      updaterNames.set(updater.id, updater.name);
    }
  }

  return {
    patientId: patient.id,
    records: records.map((record): MedicalRecordDto => {
      const sensitive = parseSensitiveClinical(record.clinicalCiphertext);
      return {
        id: record.id,
        appointmentId: record.appointmentId,
        patientId: record.patientId,
        doctorId: record.doctorId,
        doctorName: record.doctorName,
        appointmentStartsAt: record.appointmentStartsAt,
        appointmentStatus: record.appointmentStatus,
        chiefComplaint: record.chiefComplaint,
        systolicBp: record.systolicBp,
        diastolicBp: record.diastolicBp,
        pulse: record.pulse,
        temperatureC: record.temperatureC,
        spo2: record.spo2,
        heightCm: record.heightCm,
        weightKg: record.weightKg,
        bmi: record.bmi,
        diagnosisCode: record.diagnosisCode,
        diagnosis: sensitive.diagnosis,
        treatmentPlan: sensitive.treatmentPlan,
        allergies: sensitive.allergies,
        adverseReactions: sensitive.adverseReactions,
        medicationHistory: sensitive.medicationHistory,
        familyHistory: sensitive.familyHistory,
        vaccinations: sensitive.vaccinations,
        clinicalUpdatedAt: record.clinicalUpdatedAt,
        clinicalUpdatedByName: record.clinicalUpdatedByName
          ? (updaterNames.get(record.clinicalUpdatedByName) ?? null)
          : null,
        entries: entriesByRecord.get(record.id) ?? [],
        attachments: attachmentsByRecord.get(record.id) ?? [],
        createdAt: record.createdAt,
      };
    }),
  };
}
