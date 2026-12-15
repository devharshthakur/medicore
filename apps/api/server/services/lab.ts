import { randomUUID } from 'node:crypto';

import { db, schema, writeAudit, type Database } from '@medcore/db';
import type { LabResultFlag } from '@medcore/shared/constants';
import type {
  CreateLabOrderInput,
  CreateLabTestInput,
  ListLabOrdersQuery,
  ListLabTestsQuery,
  RejectLabOrderInput,
  SubmitLabResultInput,
  UpdateLabTestInput,
} from '@medcore/shared/schemas';
import type { LabOrderDto, LabTestDto } from '@medcore/shared/types';
import {
  and,
  asc,
  desc,
  eq,
  exists,
  ilike,
  isNull,
  or,
  type SQL,
} from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';

import { AppError } from '#errors/app.ts';
import { notifySafely } from '#services/notifications.ts';
import { requirePermission } from '#utils/permissions.ts';
import type { AuthContext, RequestMeta } from '#utils/session.ts';
import { getObject, putObject, validateUploadFile } from '#utils/storage.ts';

type Reader = Pick<Database, 'select'>;

const doctorUser = alias(schema.user, 'lab_doctor_user');
const patientUser = alias(schema.user, 'lab_patient_user');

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

function validateRanges(input: {
  referenceMinMale?: number | null;
  referenceMaxMale?: number | null;
  referenceMinFemale?: number | null;
  referenceMaxFemale?: number | null;
}) {
  if (
    input.referenceMinMale != null &&
    input.referenceMaxMale != null &&
    input.referenceMinMale > input.referenceMaxMale
  ) {
    throw new AppError({
      status: 400,
      code: 'BAD_REQUEST',
      message: 'Male reference minimum must not exceed maximum',
    });
  }
  if (
    input.referenceMinFemale != null &&
    input.referenceMaxFemale != null &&
    input.referenceMinFemale > input.referenceMaxFemale
  ) {
    throw new AppError({
      status: 400,
      code: 'BAD_REQUEST',
      message: 'Female reference minimum must not exceed maximum',
    });
  }
}

export function resolveRange(
  gender: string,
  item: {
    referenceMinMale: number | null;
    referenceMaxMale: number | null;
    referenceMinFemale: number | null;
    referenceMaxFemale: number | null;
  },
): { min: number | null; max: number | null } {
  if (gender === 'male') {
    return { min: item.referenceMinMale, max: item.referenceMaxMale };
  }
  if (gender === 'female') {
    return { min: item.referenceMinFemale, max: item.referenceMaxFemale };
  }
  const mins = [item.referenceMinMale, item.referenceMinFemale].filter(
    (value): value is number => value !== null,
  );
  const maxes = [item.referenceMaxMale, item.referenceMaxFemale].filter(
    (value): value is number => value !== null,
  );
  return {
    min: mins.length ? Math.min(...mins) : null,
    max: maxes.length ? Math.max(...maxes) : null,
  };
}

export function flagResult(
  value: number | null,
  range: { min: number | null; max: number | null },
): LabResultFlag | null {
  if (value === null) {
    return null;
  }
  if (range.min !== null && value < range.min) {
    return 'low';
  }
  if (range.max !== null && value > range.max) {
    return 'high';
  }
  return 'normal';
}

function toLabTestDto(row: typeof schema.labTest.$inferSelect): LabTestDto {
  return {
    id: row.id,
    hospitalId: row.hospitalId,
    name: row.name,
    code: row.code,
    unit: row.unit,
    referenceMinMale: row.referenceMinMale,
    referenceMaxMale: row.referenceMaxMale,
    referenceMinFemale: row.referenceMinFemale,
    referenceMaxFemale: row.referenceMaxFemale,
    priceMinor: row.priceMinor,
    isActive: row.isActive,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export async function listLabTests(
  actor: AuthContext,
  query: ListLabTestsQuery,
): Promise<{ tests: LabTestDto[] }> {
  requirePermission(actor, 'lab-tests.list');
  const hospitalId = requireHospitalId(actor);

  const conditions: SQL[] = [eq(schema.labTest.hospitalId, hospitalId)];
  if (query.activeOnly) {
    conditions.push(eq(schema.labTest.isActive, true));
  }
  if (query.search) {
    const pattern = `%${query.search}%`;
    conditions.push(
      or(
        ilike(schema.labTest.name, pattern),
        ilike(schema.labTest.code, pattern),
      )!,
    );
  }

  const rows = await db
    .select()
    .from(schema.labTest)
    .where(and(...conditions))
    .orderBy(asc(schema.labTest.name));
  return { tests: rows.map(toLabTestDto) };
}

export async function createLabTest(
  actor: AuthContext,
  input: CreateLabTestInput,
  meta: RequestMeta,
): Promise<LabTestDto> {
  requirePermission(actor, 'lab-tests.create');
  const hospitalId = requireHospitalId(actor);
  validateRanges(input);

  return db.transaction(async (tx) => {
    const [existing] = await tx
      .select({ id: schema.labTest.id })
      .from(schema.labTest)
      .where(
        and(
          eq(schema.labTest.hospitalId, hospitalId),
          ilike(schema.labTest.code, input.code),
        ),
      )
      .limit(1);
    if (existing) {
      conflict('A lab test with this code already exists');
    }

    const [row] = await tx
      .insert(schema.labTest)
      .values({
        id: randomUUID(),
        hospitalId,
        name: input.name,
        code: input.code,
        unit: input.unit,
        referenceMinMale: input.referenceMinMale ?? null,
        referenceMaxMale: input.referenceMaxMale ?? null,
        referenceMinFemale: input.referenceMinFemale ?? null,
        referenceMaxFemale: input.referenceMaxFemale ?? null,
        priceMinor: input.priceMinor,
      })
      .returning();

    await writeAudit(
      {
        actorId: actor.user.id,
        hospitalId,
        action: 'lab_test.create',
        entityType: 'lab_test',
        entityId: row!.id,
        ...meta,
      },
      tx,
    );
    return toLabTestDto(row!);
  });
}

export async function updateLabTest(
  actor: AuthContext,
  testId: string,
  input: UpdateLabTestInput,
  meta: RequestMeta,
): Promise<LabTestDto> {
  requirePermission(actor, 'lab-tests.update');
  const hospitalId = requireHospitalId(actor);
  validateRanges(input);

  return db.transaction(async (tx) => {
    const [row] = await tx
      .select()
      .from(schema.labTest)
      .where(
        and(
          eq(schema.labTest.id, testId),
          eq(schema.labTest.hospitalId, hospitalId),
        ),
      )
      .limit(1)
      .for('update');
    if (!row) {
      notFound('Lab test not found');
    }

    const [updated] = await tx
      .update(schema.labTest)
      .set({
        name: input.name ?? row!.name,
        code: input.code ?? row!.code,
        unit: input.unit ?? row!.unit,
        referenceMinMale:
          input.referenceMinMale === undefined
            ? row!.referenceMinMale
            : input.referenceMinMale,
        referenceMaxMale:
          input.referenceMaxMale === undefined
            ? row!.referenceMaxMale
            : input.referenceMaxMale,
        referenceMinFemale:
          input.referenceMinFemale === undefined
            ? row!.referenceMinFemale
            : input.referenceMinFemale,
        referenceMaxFemale:
          input.referenceMaxFemale === undefined
            ? row!.referenceMaxFemale
            : input.referenceMaxFemale,
        priceMinor: input.priceMinor ?? row!.priceMinor,
        isActive: input.isActive ?? row!.isActive,
      })
      .where(eq(schema.labTest.id, row!.id))
      .returning();

    await writeAudit(
      {
        actorId: actor.user.id,
        hospitalId,
        action: 'lab_test.update',
        entityType: 'lab_test',
        entityId: row!.id,
        ...meta,
      },
      tx,
    );
    return toLabTestDto(updated!);
  });
}

async function toLabOrderDto(
  executor: Reader,
  orderId: string,
): Promise<LabOrderDto> {
  const [row] = await executor
    .select({
      id: schema.labOrder.id,
      hospitalId: schema.labOrder.hospitalId,
      recordId: schema.labOrder.recordId,
      patientId: schema.labOrder.patientId,
      patientName: patientUser.name,
      patientMrn: schema.patient.mrn,
      patientGender: schema.patient.gender,
      doctorId: schema.labOrder.doctorId,
      doctorName: doctorUser.name,
      status: schema.labOrder.status,
      reportObjectKey: schema.labOrder.reportObjectKey,
      reportFileName: schema.labOrder.reportFileName,
      rejectionNote: schema.labOrder.rejectionNote,
      receivedAt: schema.labOrder.receivedAt,
      resultAt: schema.labOrder.resultAt,
      approvedAt: schema.labOrder.approvedAt,
      createdAt: schema.labOrder.createdAt,
    })
    .from(schema.labOrder)
    .innerJoin(schema.doctor, eq(schema.labOrder.doctorId, schema.doctor.id))
    .innerJoin(doctorUser, eq(schema.doctor.userId, doctorUser.id))
    .innerJoin(schema.patient, eq(schema.labOrder.patientId, schema.patient.id))
    .innerJoin(patientUser, eq(schema.patient.userId, patientUser.id))
    .where(eq(schema.labOrder.id, orderId))
    .limit(1);

  if (!row) {
    notFound('Lab order not found');
  }

  const items = await executor
    .select()
    .from(schema.labOrderItem)
    .where(eq(schema.labOrderItem.orderId, orderId))
    .orderBy(asc(schema.labOrderItem.position));

  return {
    id: row!.id,
    hospitalId: row!.hospitalId,
    recordId: row!.recordId,
    patientId: row!.patientId,
    patientName: row!.patientName,
    patientMrn: row!.patientMrn,
    doctorId: row!.doctorId,
    doctorName: row!.doctorName,
    status: row!.status,
    items: items.map((item) => {
      const range = resolveRange(row!.patientGender, item);
      return {
        id: item.id,
        testId: item.testId,
        testName: item.testName,
        unit: item.unit,
        resultValue: item.resultValue,
        resultFlag: (item.resultFlag as LabResultFlag | null) ?? null,
        resultNote: item.resultNote,
        referenceMin: range.min,
        referenceMax: range.max,
        position: item.position,
      };
    }),
    hasReport: row!.reportObjectKey !== null,
    reportFileName: row!.reportFileName,
    rejectionNote: row!.rejectionNote,
    receivedAt: row!.receivedAt,
    resultAt: row!.resultAt,
    approvedAt: row!.approvedAt,
    createdAt: row!.createdAt,
  };
}

function scopeConditions(actor: AuthContext, query: ListLabOrdersQuery): SQL[] {
  const conditions: SQL[] = [];
  if (actor.user.role === 'patient') {
    conditions.push(
      exists(
        db
          .select({ id: schema.patient.id })
          .from(schema.patient)
          .where(
            and(
              eq(schema.patient.id, schema.labOrder.patientId),
              eq(schema.patient.userId, actor.user.id),
            ),
          ),
      ),
      eq(schema.labOrder.status, 'approved'),
    );
  } else if (actor.user.role === 'doctor') {
    conditions.push(
      exists(
        db
          .select({ id: schema.doctor.id })
          .from(schema.doctor)
          .where(
            and(
              eq(schema.doctor.id, schema.labOrder.doctorId),
              eq(schema.doctor.userId, actor.user.id),
            ),
          ),
      ),
    );
  } else {
    conditions.push(eq(schema.labOrder.hospitalId, requireHospitalId(actor)));
    if (query.patientId) {
      conditions.push(eq(schema.labOrder.patientId, query.patientId));
    }
  }
  if (query.recordId) {
    conditions.push(eq(schema.labOrder.recordId, query.recordId));
  }
  if (query.status && actor.user.role !== 'patient') {
    conditions.push(eq(schema.labOrder.status, query.status));
  }
  return conditions;
}

export async function createLabOrder(
  actor: AuthContext,
  recordId: string,
  input: CreateLabOrderInput,
  meta: RequestMeta,
): Promise<LabOrderDto> {
  requirePermission(actor, 'lab-orders.create');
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
      .select({ userId: schema.doctor.userId })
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
        message: 'Only the assigned doctor can order labs',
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
      conflict('Lab orders can only be created during the encounter');
    }

    const testIds = [...new Set(input.items.map((item) => item.testId))];
    const tests = await tx
      .select()
      .from(schema.labTest)
      .where(
        and(
          eq(schema.labTest.hospitalId, hospitalId),
          eq(schema.labTest.isActive, true),
        ),
      );
    const testById = new Map(tests.map((test) => [test.id, test]));
    for (const testId of testIds) {
      if (!testById.has(testId)) {
        throw new AppError({
          status: 400,
          code: 'BAD_REQUEST',
          message: 'Order contains an unknown or inactive lab test',
        });
      }
    }

    const orderId = randomUUID();
    await tx.insert(schema.labOrder).values({
      id: orderId,
      hospitalId,
      recordId: record!.id,
      patientId: record!.patientId,
      doctorId: record!.doctorId,
      orderedById: actor.user.id,
    });

    await tx.insert(schema.labOrderItem).values(
      input.items.map((item, index) => {
        const test = testById.get(item.testId)!;
        return {
          id: randomUUID(),
          hospitalId,
          orderId,
          testId: item.testId,
          testName: test.name,
          unit: test.unit,
          referenceMinMale: test.referenceMinMale,
          referenceMaxMale: test.referenceMaxMale,
          referenceMinFemale: test.referenceMinFemale,
          referenceMaxFemale: test.referenceMaxFemale,
          priceMinor: test.priceMinor,
          position: index,
        };
      }),
    );

    await writeAudit(
      {
        actorId: actor.user.id,
        hospitalId,
        action: 'lab_order.create',
        entityType: 'lab_order',
        entityId: orderId,
        ...meta,
        metadata: { recordId: record!.id, itemCount: input.items.length },
      },
      tx,
    );

    return toLabOrderDto(tx, orderId);
  });
}

export async function listLabOrders(
  actor: AuthContext,
  query: ListLabOrdersQuery,
): Promise<{ orders: LabOrderDto[] }> {
  requirePermission(actor, 'lab-orders.list');
  const conditions = scopeConditions(actor, query);

  const rows = await db
    .select({ id: schema.labOrder.id })
    .from(schema.labOrder)
    .where(and(...conditions))
    .orderBy(desc(schema.labOrder.createdAt));

  const orders: LabOrderDto[] = [];
  for (const row of rows) {
    orders.push(await toLabOrderDto(db, row.id));
  }
  return { orders };
}

export async function getLabOrder(
  actor: AuthContext,
  orderId: string,
): Promise<LabOrderDto> {
  requirePermission(actor, 'lab-orders.read');
  const conditions = scopeConditions(actor, {});
  const [row] = await db
    .select({ id: schema.labOrder.id })
    .from(schema.labOrder)
    .where(and(eq(schema.labOrder.id, orderId), ...conditions))
    .limit(1);
  if (!row) {
    notFound('Lab order not found');
  }
  return toLabOrderDto(db, row!.id);
}

async function transitionOrder(
  actor: AuthContext,
  orderId: string,
  permission: Parameters<typeof requirePermission>[1],
  prepare: (
    row: typeof schema.labOrder.$inferSelect,
  ) => Partial<typeof schema.labOrder.$inferInsert>,
  meta: RequestMeta,
  action: string,
): Promise<LabOrderDto> {
  requirePermission(actor, permission);
  const hospitalId = requireHospitalId(actor);

  return db.transaction(async (tx) => {
    const [row] = await tx
      .select()
      .from(schema.labOrder)
      .where(
        and(
          eq(schema.labOrder.id, orderId),
          eq(schema.labOrder.hospitalId, hospitalId),
        ),
      )
      .limit(1)
      .for('update');
    if (!row) {
      notFound('Lab order not found');
    }

    const patch = prepare(row!);
    await tx
      .update(schema.labOrder)
      .set(patch)
      .where(eq(schema.labOrder.id, row!.id));

    await writeAudit(
      {
        actorId: actor.user.id,
        hospitalId,
        action,
        entityType: 'lab_order',
        entityId: row!.id,
        ...meta,
      },
      tx,
    );

    return toLabOrderDto(tx, row!.id);
  });
}

export async function receiveLabOrder(
  actor: AuthContext,
  orderId: string,
  meta: RequestMeta,
): Promise<LabOrderDto> {
  return transitionOrder(
    actor,
    orderId,
    'lab-orders.receive',
    (row) => {
      if (row.status !== 'ordered') {
        conflict('Only an ordered lab order can be received');
      }
      return {
        status: 'sample_collected',
        receivedById: actor.user.id,
        receivedAt: new Date(),
      };
    },
    meta,
    'lab_order.receive',
  );
}

export async function submitLabResult(
  actor: AuthContext,
  orderId: string,
  input: SubmitLabResultInput,
  meta: RequestMeta,
): Promise<LabOrderDto> {
  requirePermission(actor, 'lab-orders.result');
  const hospitalId = requireHospitalId(actor);

  return db.transaction(async (tx) => {
    const [row] = await tx
      .select()
      .from(schema.labOrder)
      .where(
        and(
          eq(schema.labOrder.id, orderId),
          eq(schema.labOrder.hospitalId, hospitalId),
        ),
      )
      .limit(1)
      .for('update');
    if (!row) {
      notFound('Lab order not found');
    }
    if (!['sample_collected', 'in_progress'].includes(row!.status)) {
      conflict('Results can only be entered for a collected sample');
    }

    const [patientRow] = await tx
      .select({ gender: schema.patient.gender })
      .from(schema.patient)
      .where(eq(schema.patient.id, row!.patientId))
      .limit(1);
    const gender = patientRow?.gender ?? 'other';

    const items = await tx
      .select()
      .from(schema.labOrderItem)
      .where(eq(schema.labOrderItem.orderId, row!.id))
      .for('update');
    const itemById = new Map(items.map((item) => [item.id, item]));

    if (
      input.items.length !== items.length ||
      input.items.some((item) => !itemById.has(item.itemId))
    ) {
      throw new AppError({
        status: 400,
        code: 'BAD_REQUEST',
        message: 'A result is required for every ordered test',
      });
    }

    for (const result of input.items) {
      const item = itemById.get(result.itemId)!;
      const flag = flagResult(result.value, resolveRange(gender, item));
      await tx
        .update(schema.labOrderItem)
        .set({
          resultValue: result.value,
          resultFlag: flag,
          resultNote: result.note ?? null,
        })
        .where(eq(schema.labOrderItem.id, item.id));
    }

    await tx
      .update(schema.labOrder)
      .set({
        status: 'result_submitted',
        resultById: actor.user.id,
        resultAt: new Date(),
      })
      .where(eq(schema.labOrder.id, row!.id));

    await writeAudit(
      {
        actorId: actor.user.id,
        hospitalId,
        action: 'lab_order.result.submit',
        entityType: 'lab_order',
        entityId: row!.id,
        ...meta,
      },
      tx,
    );

    return toLabOrderDto(tx, row!.id);
  });
}

export async function uploadLabReport(
  actor: AuthContext,
  orderId: string,
  file: { name: string; type: string; size: number; data: Buffer },
  meta: RequestMeta,
): Promise<LabOrderDto> {
  requirePermission(actor, 'lab-orders.report');
  const hospitalId = requireHospitalId(actor);
  const { extension } = validateUploadFile(file);

  const [row] = await db
    .select()
    .from(schema.labOrder)
    .where(
      and(
        eq(schema.labOrder.id, orderId),
        eq(schema.labOrder.hospitalId, hospitalId),
      ),
    )
    .limit(1);
  if (!row) {
    notFound('Lab order not found');
  }
  if (
    !['sample_collected', 'in_progress', 'result_submitted'].includes(
      row!.status,
    )
  ) {
    conflict('A report can only be attached before approval');
  }

  const objectKey = `lab-reports/${hospitalId}/${row!.id}/${randomUUID()}.${extension}`;
  await putObject(objectKey, file.data, file.type);

  return db.transaction(async (tx) => {
    await tx
      .update(schema.labOrder)
      .set({
        reportObjectKey: objectKey,
        reportFileName: file.name.slice(0, 255),
      })
      .where(eq(schema.labOrder.id, row!.id));
    await writeAudit(
      {
        actorId: actor.user.id,
        hospitalId,
        action: 'lab_order.report.upload',
        entityType: 'lab_order',
        entityId: row!.id,
        ...meta,
        metadata: { contentType: file.type, sizeBytes: file.size },
      },
      tx,
    );
    return toLabOrderDto(tx, row!.id);
  });
}

export async function approveLabOrder(
  actor: AuthContext,
  orderId: string,
  meta: RequestMeta,
): Promise<LabOrderDto> {
  const order = await transitionOrder(
    actor,
    orderId,
    'lab-orders.approve',
    (row) => {
      if (row.status !== 'result_submitted') {
        conflict('Only a submitted result can be approved');
      }
      if (
        row.resultById === actor.user.id &&
        actor.user.role !== 'hospital-admin'
      ) {
        conflict('The person who entered a result cannot approve it');
      }
      return {
        status: 'approved',
        approvedById: actor.user.id,
        approvedAt: new Date(),
      };
    },
    meta,
    'lab_order.approve',
  );

  const [doctorRow] = await db
    .select({ userId: schema.doctor.userId })
    .from(schema.doctor)
    .where(eq(schema.doctor.id, order.doctorId))
    .limit(1);
  const [patientRow] = await db
    .select({ userId: schema.patient.userId })
    .from(schema.patient)
    .where(eq(schema.patient.id, order.patientId))
    .limit(1);
  await notifySafely({
    hospitalId: order.hospitalId,
    recipientIds: [doctorRow?.userId ?? '', patientRow?.userId ?? ''],
    type: 'lab.approved',
    title: 'Lab report approved',
    body: 'A lab report for your encounter has been approved and is ready to view.',
    link: '/lab',
    entityType: 'lab_order',
    entityId: order.id,
  });
  return order;
}

export async function rejectLabOrder(
  actor: AuthContext,
  orderId: string,
  input: RejectLabOrderInput,
  meta: RequestMeta,
): Promise<LabOrderDto> {
  return transitionOrder(
    actor,
    orderId,
    'lab-orders.reject',
    (row) => {
      if (row.status !== 'result_submitted') {
        conflict('Only a submitted result can be rejected');
      }
      return { status: 'rejected', rejectionNote: input.note };
    },
    meta,
    'lab_order.reject',
  );
}

export async function downloadLabReport(
  actor: AuthContext,
  orderId: string,
): Promise<{ data: Buffer; fileName: string; contentType: string }> {
  requirePermission(actor, 'lab-orders.read');
  const order = await getLabOrder(actor, orderId);

  const [row] = await db
    .select({
      reportObjectKey: schema.labOrder.reportObjectKey,
      reportFileName: schema.labOrder.reportFileName,
    })
    .from(schema.labOrder)
    .where(eq(schema.labOrder.id, order.id))
    .limit(1);

  if (!row?.reportObjectKey) {
    notFound('Lab report file not found');
  }

  const extension = row.reportFileName?.split('.').pop()?.toLowerCase() ?? '';
  const contentType =
    extension === 'pdf'
      ? 'application/pdf'
      : extension === 'png'
        ? 'image/png'
        : extension === 'webp'
          ? 'image/webp'
          : 'image/jpeg';

  return {
    data: await getObject(row.reportObjectKey),
    fileName: row.reportFileName ?? `lab-report.${extension || 'pdf'}`,
    contentType,
  };
}
