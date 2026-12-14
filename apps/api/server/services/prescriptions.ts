import { randomUUID } from 'node:crypto';

import { db, schema, writeAudit, type Database } from '@medcore/db';
import type {
  CreatePrescriptionInput,
  ListPrescriptionsQuery,
} from '@medcore/shared/schemas';
import type { PrescriptionDto } from '@medcore/shared/types';
import { and, asc, desc, eq, exists, gte, isNull, type SQL } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import PDFDocument from 'pdfkit';

import { AppError } from '#errors/app.ts';
import {
  notifySafely,
  recipientsInHospitalByRoles,
} from '#services/notifications.ts';
import { requirePermission } from '#utils/permissions.ts';
import type { AuthContext, RequestMeta } from '#utils/session.ts';
import { getObject, putObject, validateUploadFile } from '#utils/storage.ts';

type Reader = Pick<Database, 'select'>;

function notFound(message: string): never {
  throw new AppError({ status: 404, code: 'NOT_FOUND', message });
}

function conflict(message: string): never {
  throw new AppError({ status: 409, code: 'CONFLICT', message });
}

function requireHospitalId(actor: AuthContext): string {
  if (!actor.user.hospitalId) {
    throw new AppError({
      status: 403,
      code: 'FORBIDDEN',
      message: 'Forbidden',
    });
  }
  return actor.user.hospitalId;
}

const doctorUser = alias(schema.user, 'prescription_doctor_user');
const patientUser = alias(schema.user, 'prescription_patient_user');

async function toPrescriptionDto(
  executor: Reader,
  prescriptionId: string,
): Promise<PrescriptionDto> {
  const [row] = await executor
    .select({
      id: schema.prescription.id,
      hospitalId: schema.prescription.hospitalId,
      recordId: schema.prescription.recordId,
      doctorId: schema.prescription.doctorId,
      doctorName: doctorUser.name,
      patientId: schema.prescription.patientId,
      patientName: patientUser.name,
      patientMrn: schema.patient.mrn,
      status: schema.prescription.status,
      verifiedAt: schema.prescription.verifiedAt,
      dispensedAt: schema.prescription.dispensedAt,
      createdAt: schema.prescription.createdAt,
    })
    .from(schema.prescription)
    .innerJoin(
      schema.doctor,
      eq(schema.prescription.doctorId, schema.doctor.id),
    )
    .innerJoin(doctorUser, eq(schema.doctor.userId, doctorUser.id))
    .innerJoin(
      schema.patient,
      eq(schema.prescription.patientId, schema.patient.id),
    )
    .innerJoin(patientUser, eq(schema.patient.userId, patientUser.id))
    .where(eq(schema.prescription.id, prescriptionId))
    .limit(1);

  if (!row) {
    notFound('Prescription not found');
  }

  const items = await executor
    .select()
    .from(schema.prescriptionItem)
    .where(eq(schema.prescriptionItem.prescriptionId, prescriptionId))
    .orderBy(asc(schema.prescriptionItem.position));

  return {
    ...row!,
    items: items.map((item) => ({
      id: item.id,
      medicineId: item.medicineId,
      medicineName: item.medicineName,
      form: item.form,
      dosage: item.dosage,
      frequency: item.frequency,
      durationDays: item.durationDays,
      instructions: item.instructions,
      quantity: item.quantity,
      position: item.position,
    })),
  };
}

function scopeConditions(
  actor: AuthContext,
  query: ListPrescriptionsQuery,
): SQL[] {
  const conditions: SQL[] = [];
  if (actor.user.role === 'patient') {
    conditions.push(
      exists(
        db
          .select({ id: schema.patient.id })
          .from(schema.patient)
          .where(
            and(
              eq(schema.patient.id, schema.prescription.patientId),
              eq(schema.patient.userId, actor.user.id),
            ),
          ),
      ),
    );
  } else if (actor.user.role === 'doctor') {
    conditions.push(
      exists(
        db
          .select({ id: schema.doctor.id })
          .from(schema.doctor)
          .where(
            and(
              eq(schema.doctor.id, schema.prescription.doctorId),
              eq(schema.doctor.userId, actor.user.id),
            ),
          ),
      ),
    );
  } else {
    conditions.push(
      eq(schema.prescription.hospitalId, requireHospitalId(actor)),
    );
    if (query.patientId) {
      conditions.push(eq(schema.prescription.patientId, query.patientId));
    }
  }
  if (query.recordId) {
    conditions.push(eq(schema.prescription.recordId, query.recordId));
  }
  if (query.status) {
    conditions.push(eq(schema.prescription.status, query.status));
  }
  return conditions;
}

export async function createPrescription(
  actor: AuthContext,
  recordId: string,
  input: CreatePrescriptionInput,
  meta: RequestMeta,
): Promise<PrescriptionDto> {
  requirePermission(actor, 'prescriptions.create');
  const hospitalId = requireHospitalId(actor);

  return db.transaction(async (tx) => {
    const [record] = await tx
      .select()
      .from(schema.medicalRecord)
      .where(
        and(
          eq(schema.medicalRecord.id, recordId),
          eq(schema.medicalRecord.hospitalId, hospitalId),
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
          eq(schema.doctor.id, record!.doctorId),
          isNull(schema.doctor.deletedAt),
        ),
      )
      .limit(1);
    if (doctor?.userId !== actor.user.id) {
      throw new AppError({
        status: 403,
        code: 'FORBIDDEN',
        message: 'Only the assigned doctor can issue prescriptions',
      });
    }

    const [appointment] = await tx
      .select({ status: schema.appointment.status })
      .from(schema.appointment)
      .where(
        and(
          eq(schema.appointment.id, record!.appointmentId),
          isNull(schema.appointment.deletedAt),
        ),
      )
      .limit(1);
    if (appointment?.status !== 'in_progress') {
      conflict('Prescriptions can only be issued during the encounter');
    }

    const medicineIds = [
      ...new Set(input.items.map((item) => item.medicineId)),
    ];
    const medicines = await tx
      .select()
      .from(schema.medicine)
      .where(
        and(
          eq(schema.medicine.hospitalId, hospitalId),
          eq(schema.medicine.isActive, true),
        ),
      );
    const medicineById = new Map(
      medicines.map((medicine) => [medicine.id, medicine]),
    );
    for (const medicineId of medicineIds) {
      if (!medicineById.has(medicineId)) {
        throw new AppError({
          status: 400,
          code: 'BAD_REQUEST',
          message: 'Prescription contains an unknown or inactive medicine',
        });
      }
    }

    const prescriptionId = randomUUID();
    await tx.insert(schema.prescription).values({
      id: prescriptionId,
      hospitalId,
      recordId: record!.id,
      doctorId: record!.doctorId,
      patientId: record!.patientId,
      issuedById: actor.user.id,
    });

    await tx.insert(schema.prescriptionItem).values(
      input.items.map((item, index) => {
        const medicine = medicineById.get(item.medicineId)!;
        return {
          id: randomUUID(),
          hospitalId,
          prescriptionId,
          medicineId: item.medicineId,
          medicineName: medicine.name,
          form: medicine.form,
          dosage: item.dosage,
          frequency: item.frequency,
          durationDays: item.durationDays,
          instructions: item.instructions ?? null,
          quantity: item.quantity,
          position: index,
        };
      }),
    );

    await writeAudit(
      {
        actorId: actor.user.id,
        hospitalId,
        action: 'prescription.create',
        entityType: 'prescription',
        entityId: prescriptionId,
        ...meta,
        metadata: { recordId: record!.id, itemCount: input.items.length },
      },
      tx,
    );

    return toPrescriptionDto(tx, prescriptionId);
  });
}

export async function listPrescriptions(
  actor: AuthContext,
  query: ListPrescriptionsQuery,
): Promise<{ prescriptions: PrescriptionDto[] }> {
  requirePermission(actor, 'prescriptions.list');
  const conditions = scopeConditions(actor, query);

  const rows = await db
    .select({ id: schema.prescription.id })
    .from(schema.prescription)
    .where(and(...conditions))
    .orderBy(desc(schema.prescription.createdAt));

  const prescriptions: PrescriptionDto[] = [];
  for (const row of rows) {
    prescriptions.push(await toPrescriptionDto(db, row.id));
  }
  return { prescriptions };
}

export async function getPrescription(
  actor: AuthContext,
  prescriptionId: string,
): Promise<PrescriptionDto> {
  requirePermission(actor, 'prescriptions.read');
  const conditions = scopeConditions(actor, {});
  const [row] = await db
    .select({ id: schema.prescription.id })
    .from(schema.prescription)
    .where(and(eq(schema.prescription.id, prescriptionId), ...conditions))
    .limit(1);
  if (!row) {
    notFound('Prescription not found');
  }
  return toPrescriptionDto(db, row!.id);
}

export async function verifyPrescription(
  actor: AuthContext,
  prescriptionId: string,
  meta: RequestMeta,
): Promise<PrescriptionDto> {
  requirePermission(actor, 'prescriptions.verify');
  const hospitalId = requireHospitalId(actor);

  return db.transaction(async (tx) => {
    const [row] = await tx
      .select()
      .from(schema.prescription)
      .where(
        and(
          eq(schema.prescription.id, prescriptionId),
          eq(schema.prescription.hospitalId, hospitalId),
        ),
      )
      .limit(1)
      .for('update');
    if (!row) {
      notFound('Prescription not found');
    }
    if (row!.status !== 'issued') {
      conflict('Only an issued prescription can be verified');
    }

    await tx
      .update(schema.prescription)
      .set({
        status: 'verified',
        verifiedById: actor.user.id,
        verifiedAt: new Date(),
      })
      .where(eq(schema.prescription.id, row!.id));

    await writeAudit(
      {
        actorId: actor.user.id,
        hospitalId,
        action: 'prescription.verify',
        entityType: 'prescription',
        entityId: row!.id,
        ...meta,
      },
      tx,
    );

    return toPrescriptionDto(tx, row!.id);
  });
}

export async function dispensePrescription(
  actor: AuthContext,
  prescriptionId: string,
  meta: RequestMeta,
): Promise<PrescriptionDto> {
  requirePermission(actor, 'prescriptions.dispense');
  const hospitalId = requireHospitalId(actor);
  const today = new Date().toISOString().slice(0, 10);

  const dispensed = await db.transaction(async (tx) => {
    const [row] = await tx
      .select()
      .from(schema.prescription)
      .where(
        and(
          eq(schema.prescription.id, prescriptionId),
          eq(schema.prescription.hospitalId, hospitalId),
        ),
      )
      .limit(1)
      .for('update');
    if (!row) {
      notFound('Prescription not found');
    }
    if (row!.status !== 'verified') {
      conflict('Only a verified prescription can be dispensed');
    }

    const items = await tx
      .select()
      .from(schema.prescriptionItem)
      .where(eq(schema.prescriptionItem.prescriptionId, row!.id))
      .orderBy(asc(schema.prescriptionItem.position));

    for (const item of items) {
      let remaining = item.quantity;
      const batches = await tx
        .select()
        .from(schema.medicineBatch)
        .where(
          and(
            eq(schema.medicineBatch.medicineId, item.medicineId),
            eq(schema.medicineBatch.hospitalId, hospitalId),
            gte(schema.medicineBatch.expiryDate, today),
          ),
        )
        .orderBy(asc(schema.medicineBatch.expiryDate))
        .for('update');

      for (const batch of batches) {
        if (remaining <= 0) break;
        if (batch.quantity <= 0) continue;
        const take = Math.min(batch.quantity, remaining);
        await tx
          .update(schema.medicineBatch)
          .set({ quantity: batch.quantity - take })
          .where(eq(schema.medicineBatch.id, batch.id));
        await tx.insert(schema.dispensingAllocation).values({
          id: randomUUID(),
          hospitalId,
          prescriptionId: row!.id,
          batchId: batch.id,
          quantity: take,
        });
        remaining -= take;
      }

      if (remaining > 0) {
        throw new AppError({
          status: 409,
          code: 'CONFLICT',
          message: `Insufficient in-date stock for ${item.medicineName}`,
        });
      }
    }

    await tx
      .update(schema.prescription)
      .set({
        status: 'dispensed',
        dispensedById: actor.user.id,
        dispensedAt: new Date(),
      })
      .where(eq(schema.prescription.id, row!.id));

    await writeAudit(
      {
        actorId: actor.user.id,
        hospitalId,
        action: 'prescription.dispense',
        entityType: 'prescription',
        entityId: row!.id,
        ...meta,
      },
      tx,
    );

    return toPrescriptionDto(tx, row!.id);
  });

  const [patientRow] = await db
    .select({ userId: schema.patient.userId })
    .from(schema.patient)
    .where(eq(schema.patient.id, dispensed.patientId))
    .limit(1);
  await notifySafely({
    hospitalId: dispensed.hospitalId,
    recipientIds: [patientRow?.userId ?? ''],
    type: 'prescription.ready',
    title: 'Prescription ready at pharmacy',
    body: 'Your prescription has been dispensed and is ready.',
    link: '/patients',
    entityType: 'prescription',
    entityId: dispensed.id,
  });

  const medicineIds = [
    ...new Set(dispensed.items.map((item) => item.medicineId)),
  ];
  for (const medicineId of medicineIds) {
    const [medicine] = await db
      .select()
      .from(schema.medicine)
      .where(eq(schema.medicine.id, medicineId))
      .limit(1);
    if (!medicine) continue;
    const batches = await db
      .select()
      .from(schema.medicineBatch)
      .where(eq(schema.medicineBatch.medicineId, medicineId));
    const available = batches
      .filter((batch) => batch.expiryDate >= today)
      .reduce((sum, batch) => sum + batch.quantity, 0);
    if (available <= medicine.reorderLevel) {
      const recipients = await recipientsInHospitalByRoles(
        dispensed.hospitalId,
        ['pharmacist', 'hospital-admin'],
      );
      await notifySafely({
        hospitalId: dispensed.hospitalId,
        recipientIds: recipients,
        type: 'low_stock',
        title: 'Low stock alert',
        body: `${medicine.name} is low on stock (${available} remaining).`,
        link: '/pharmacy',
        entityType: 'medicine',
        entityId: medicine.id,
      });
    }
  }

  return dispensed;
}

export async function uploadDoctorSignature(
  actor: AuthContext,
  file: { name: string; type: string; size: number; data: Buffer },
  meta: RequestMeta,
): Promise<{ hasSignature: true }> {
  requirePermission(actor, 'doctors.signature.write');
  if (!file.type.startsWith('image/')) {
    throw new AppError({
      status: 400,
      code: 'BAD_REQUEST',
      message: 'Signature must be an image file',
    });
  }
  const { extension } = validateUploadFile(file);

  const [doctor] = await db
    .select({ id: schema.doctor.id })
    .from(schema.doctor)
    .where(
      and(
        eq(schema.doctor.userId, actor.user.id),
        isNull(schema.doctor.deletedAt),
      ),
    )
    .limit(1);
  if (!doctor) {
    notFound('Doctor profile not found');
  }

  const objectKey = `signatures/${doctor!.id}/${randomUUID()}.${extension}`;
  await putObject(objectKey, file.data, file.type);

  await db.transaction(async (tx) => {
    await tx
      .update(schema.doctor)
      .set({ signatureObjectKey: objectKey })
      .where(eq(schema.doctor.id, doctor!.id));
    await writeAudit(
      {
        actorId: actor.user.id,
        hospitalId: actor.user.hospitalId,
        action: 'doctor.signature.update',
        entityType: 'doctor',
        entityId: doctor!.id,
        ...meta,
      },
      tx,
    );
  });

  return { hasSignature: true };
}

export async function generatePrescriptionPdf(
  actor: AuthContext,
  prescriptionId: string,
): Promise<Buffer> {
  requirePermission(actor, 'prescriptions.pdf');
  const prescription = await getPrescription(actor, prescriptionId);

  const [hospitalRow] = await db
    .select({ name: schema.organization.name })
    .from(schema.organization)
    .where(eq(schema.organization.id, prescription.hospitalId))
    .limit(1);
  const [doctorRow] = await db
    .select({
      licenseNumber: schema.doctor.licenseNumber,
      signatureObjectKey: schema.doctor.signatureObjectKey,
    })
    .from(schema.doctor)
    .where(eq(schema.doctor.id, prescription.doctorId))
    .limit(1);

  let signature: Buffer | null = null;
  if (doctorRow?.signatureObjectKey) {
    try {
      signature = await getObject(doctorRow.signatureObjectKey);
    } catch {
      signature = null;
    }
  }

  const doc = new PDFDocument({ margin: 50 });
  const chunks: Buffer[] = [];
  const done = new Promise<Buffer>((resolve, reject) => {
    doc.on('data', (chunk: Buffer | Uint8Array) =>
      chunks.push(Buffer.from(chunk)),
    );
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
  });

  doc
    .fontSize(20)
    .font('Helvetica-Bold')
    .text(hospitalRow?.name ?? 'Hospital', { align: 'center' });
  doc
    .fontSize(12)
    .font('Helvetica')
    .text('Prescription', { align: 'center' })
    .moveDown();

  doc
    .fontSize(11)
    .text(`Patient: ${prescription.patientName} (${prescription.patientMrn})`);
  doc.text(
    `Doctor: ${prescription.doctorName}${doctorRow ? ` · Licence ${doctorRow.licenseNumber}` : ''}`,
  );
  doc.text(
    `Date: ${new Date(prescription.createdAt).toLocaleDateString('en-GB')}`,
  );
  doc.text(`Status: ${prescription.status}`);
  doc.moveDown();

  for (const item of prescription.items) {
    doc
      .font('Helvetica-Bold')
      .text(`${item.medicineName} (${item.form}) — ${item.dosage}`)
      .font('Helvetica')
      .text(
        `Frequency: ${item.frequency} · Duration: ${item.durationDays} day(s) · Quantity: ${item.quantity}`,
      );
    if (item.instructions) {
      doc.text(`Instructions: ${item.instructions}`);
    }
    doc.moveDown(0.5);
  }

  if (signature) {
    doc.moveDown();
    try {
      doc.image(signature, { width: 160 });
    } catch {
      doc.text(prescription.doctorName);
    }
  } else {
    doc.moveDown().text(prescription.doctorName);
  }
  doc.text('Doctor signature');

  doc.end();
  return done;
}
