import { db, schema } from '@medcore/db';
import type {
  AnalyticsOverviewQuery,
  AuditListQuery,
  GlobalSearchQuery,
} from '@medcore/shared/schemas';
import type {
  AnalyticsDayPoint,
  AnalyticsOverviewDto,
  AuditEntryDto,
  GlobalSearchResponse,
} from '@medcore/shared/types';
import {
  and,
  desc,
  eq,
  gte,
  ilike,
  isNull,
  lt,
  or,
  type SQL,
} from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';

import { AppError } from '#errors/app.ts';
import { requirePermission } from '#utils/permissions.ts';
import type { AuthContext } from '#utils/session.ts';

const searchPatientUser = alias(schema.user, 'search_patient_user');
const searchDoctorUser = alias(schema.user, 'search_doctor_user');
const auditActor = alias(schema.user, 'audit_actor');

function badRequest(message: string): never {
  throw new AppError({ status: 400, code: 'BAD_REQUEST', message });
}

function resolveHospitalId(actor: AuthContext, requested?: string): string {
  if (actor.user.role === 'super-admin') {
    if (!requested) {
      badRequest('hospitalId is required');
    }
    return requested!;
  }
  if (!actor.user.hospitalId) {
    throw new AppError({
      status: 403,
      code: 'FORBIDDEN',
      message: 'Forbidden',
    });
  }
  return actor.user.hospitalId;
}

function dateRange(query: AnalyticsOverviewQuery): {
  from: string;
  to: string;
} {
  const today = new Date().toISOString().slice(0, 10);
  const to = query.to ?? today;
  let from = query.from;
  if (!from) {
    const date = new Date(`${to}T00:00:00.000Z`);
    date.setUTCDate(date.getUTCDate() - 6);
    from = date.toISOString().slice(0, 10);
  }
  if (from > to) {
    badRequest('from date must be before to date');
  }
  const spanDays =
    (new Date(`${to}T00:00:00.000Z`).getTime() -
      new Date(`${from}T00:00:00.000Z`).getTime()) /
    86_400_000;
  if (spanDays > 366) {
    badRequest('Date range is limited to one year');
  }
  return { from, to };
}

function dayList(from: string, to: string): string[] {
  const days: string[] = [];
  const cursor = new Date(`${from}T00:00:00.000Z`);
  const end = new Date(`${to}T00:00:00.000Z`);
  while (cursor <= end) {
    days.push(cursor.toISOString().slice(0, 10));
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return days;
}

function series(
  days: string[],
  values: { date: Date; amount: number }[],
): AnalyticsDayPoint[] {
  const totals = new Map<string, number>();
  for (const row of values) {
    const key = row.date.toISOString().slice(0, 10);
    totals.set(key, (totals.get(key) ?? 0) + row.amount);
  }
  return days.map((date) => ({ date, value: totals.get(date) ?? 0 }));
}

export async function getAnalyticsOverview(
  actor: AuthContext,
  query: AnalyticsOverviewQuery,
): Promise<AnalyticsOverviewDto> {
  requirePermission(actor, 'analytics.overview');
  const hospitalId = resolveHospitalId(actor, query.hospitalId);
  const { from, to } = dateRange(query);
  const days = dayList(from, to);
  const fromDate = new Date(`${from}T00:00:00.000Z`);
  const toExclusive = new Date(`${to}T00:00:00.000Z`);
  toExclusive.setUTCDate(toExclusive.getUTCDate() + 1);

  const today = new Date().toISOString().slice(0, 10);
  const todayStart = new Date(`${today}T00:00:00.000Z`);
  const tomorrow = new Date(todayStart);
  tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);

  const [
    paidRows,
    appointmentRows,
    patientRows,
    todayAppointments,
    todayPaid,
    doctorCountRows,
    bedRows,
    pendingLabRows,
    medicineRows,
    batchRows,
  ] = await Promise.all([
    db
      .select({
        paidAt: schema.invoice.paidAt,
        totalMinor: schema.invoice.totalMinor,
      })
      .from(schema.invoice)
      .where(
        and(
          eq(schema.invoice.hospitalId, hospitalId),
          eq(schema.invoice.status, 'paid'),
          gte(schema.invoice.paidAt, fromDate),
          lt(schema.invoice.paidAt, toExclusive),
        ),
      ),
    db
      .select({ startsAt: schema.appointment.startsAt })
      .from(schema.appointment)
      .where(
        and(
          eq(schema.appointment.hospitalId, hospitalId),
          isNull(schema.appointment.deletedAt),
          gte(schema.appointment.startsAt, fromDate),
          lt(schema.appointment.startsAt, toExclusive),
        ),
      ),
    db
      .select({ createdAt: schema.patient.createdAt })
      .from(schema.patient)
      .where(
        and(
          eq(schema.patient.hospitalId, hospitalId),
          isNull(schema.patient.deletedAt),
          gte(schema.patient.createdAt, fromDate),
          lt(schema.patient.createdAt, toExclusive),
        ),
      ),
    db
      .select({ patientId: schema.appointment.patientId })
      .from(schema.appointment)
      .where(
        and(
          eq(schema.appointment.hospitalId, hospitalId),
          isNull(schema.appointment.deletedAt),
          gte(schema.appointment.startsAt, todayStart),
          lt(schema.appointment.startsAt, tomorrow),
        ),
      ),
    db
      .select({ totalMinor: schema.invoice.totalMinor })
      .from(schema.invoice)
      .where(
        and(
          eq(schema.invoice.hospitalId, hospitalId),
          eq(schema.invoice.status, 'paid'),
          gte(schema.invoice.paidAt, todayStart),
          lt(schema.invoice.paidAt, tomorrow),
        ),
      ),
    db
      .select({ id: schema.doctor.id })
      .from(schema.doctor)
      .where(
        and(
          eq(schema.doctor.hospitalId, hospitalId),
          isNull(schema.doctor.deletedAt),
        ),
      ),
    db
      .select({ status: schema.hospitalBed.status })
      .from(schema.hospitalBed)
      .where(eq(schema.hospitalBed.hospitalId, hospitalId)),
    db
      .select({ id: schema.labOrder.id })
      .from(schema.labOrder)
      .where(
        and(
          eq(schema.labOrder.hospitalId, hospitalId),
          eq(schema.labOrder.status, 'result_submitted'),
        ),
      ),
    db
      .select({
        id: schema.medicine.id,
        reorderLevel: schema.medicine.reorderLevel,
      })
      .from(schema.medicine)
      .where(
        and(
          eq(schema.medicine.hospitalId, hospitalId),
          eq(schema.medicine.isActive, true),
        ),
      ),
    db
      .select({
        medicineId: schema.medicineBatch.medicineId,
        quantity: schema.medicineBatch.quantity,
        expiryDate: schema.medicineBatch.expiryDate,
      })
      .from(schema.medicineBatch)
      .where(eq(schema.medicineBatch.hospitalId, hospitalId)),
  ]);

  const availableByMedicine = new Map<string, number>();
  for (const batch of batchRows) {
    if (batch.expiryDate >= today) {
      availableByMedicine.set(
        batch.medicineId,
        (availableByMedicine.get(batch.medicineId) ?? 0) + batch.quantity,
      );
    }
  }
  const lowStockMedicines = medicineRows.filter(
    (medicine) =>
      (availableByMedicine.get(medicine.id) ?? 0) <= medicine.reorderLevel,
  ).length;

  return {
    from,
    to,
    hospitalId,
    kpis: {
      patientsToday: new Set(todayAppointments.map((row) => row.patientId))
        .size,
      revenueTodayMinor: todayPaid.reduce(
        (sum, row) => sum + row.totalMinor,
        0,
      ),
      activeDoctors: doctorCountRows.length,
      occupiedBeds: bedRows.filter((bed) => bed.status === 'occupied').length,
      totalBeds: bedRows.length,
      pendingLabApprovals: pendingLabRows.length,
      lowStockMedicines,
    },
    revenueByDay: series(
      days,
      paidRows
        .filter((row) => row.paidAt !== null)
        .map((row) => ({ date: row.paidAt!, amount: row.totalMinor })),
    ),
    appointmentsByDay: series(
      days,
      appointmentRows.map((row) => ({ date: row.startsAt, amount: 1 })),
    ),
    newPatientsByDay: series(
      days,
      patientRows.map((row) => ({ date: row.createdAt, amount: 1 })),
    ),
  };
}

export async function listAuditEntries(
  actor: AuthContext,
  query: AuditListQuery,
): Promise<{ entries: AuditEntryDto[] }> {
  requirePermission(actor, 'audit.list');

  const conditions: SQL[] = [];
  if (actor.user.role === 'super-admin') {
    if (query.hospitalId) {
      conditions.push(eq(schema.auditLog.hospitalId, query.hospitalId));
    }
  } else {
    if (!actor.user.hospitalId) {
      throw new AppError({
        status: 403,
        code: 'FORBIDDEN',
        message: 'Forbidden',
      });
    }
    conditions.push(eq(schema.auditLog.hospitalId, actor.user.hospitalId));
  }

  const rows = await db
    .select({
      id: schema.auditLog.id,
      actorName: auditActor.name,
      action: schema.auditLog.action,
      entityType: schema.auditLog.entityType,
      entityId: schema.auditLog.entityId,
      hospitalId: schema.auditLog.hospitalId,
      ipAddress: schema.auditLog.ipAddress,
      createdAt: schema.auditLog.createdAt,
    })
    .from(schema.auditLog)
    .leftJoin(auditActor, eq(schema.auditLog.actorId, auditActor.id))
    .where(conditions.length ? and(...conditions) : undefined)
    .orderBy(desc(schema.auditLog.createdAt))
    .limit(query.limit ?? 50);

  return {
    entries: rows.map((row) => ({
      id: row.id,
      actorName: row.actorName,
      action: row.action,
      entityType: row.entityType,
      entityId: row.entityId,
      hospitalId: row.hospitalId,
      ipAddress: row.ipAddress,
      createdAt: row.createdAt,
    })),
  };
}

export async function globalSearch(
  actor: AuthContext,
  query: GlobalSearchQuery,
): Promise<GlobalSearchResponse> {
  requirePermission(actor, 'search.global');
  const hospitalId =
    actor.user.role === 'super-admin'
      ? query.hospitalId
      : actor.user.hospitalId;
  if (actor.user.role !== 'super-admin' && !hospitalId) {
    throw new AppError({
      status: 403,
      code: 'FORBIDDEN',
      message: 'Forbidden',
    });
  }

  const pattern = `%${query.q}%`;
  const today = new Date().toISOString().slice(0, 10);

  const patientConditions: SQL[] = [isNull(schema.patient.deletedAt)];
  if (hospitalId) {
    patientConditions.push(eq(schema.patient.hospitalId, hospitalId));
  }
  patientConditions.push(
    or(
      ilike(searchPatientUser.name, pattern),
      ilike(searchPatientUser.email, pattern),
      ilike(schema.patient.mrn, pattern),
      ilike(schema.patient.phone, pattern),
    )!,
  );

  const doctorConditions: SQL[] = [isNull(schema.doctor.deletedAt)];
  if (hospitalId) {
    doctorConditions.push(eq(schema.doctor.hospitalId, hospitalId));
  }
  doctorConditions.push(
    or(
      ilike(searchDoctorUser.name, pattern),
      ilike(schema.doctor.specialisation, pattern),
    )!,
  );

  const medicineConditions: SQL[] = [eq(schema.medicine.isActive, true)];
  if (hospitalId) {
    medicineConditions.push(eq(schema.medicine.hospitalId, hospitalId));
  }
  medicineConditions.push(
    or(
      ilike(schema.medicine.name, pattern),
      ilike(schema.medicine.genericName, pattern),
    )!,
  );

  const [patientRows, doctorRows, medicineRows] = await Promise.all([
    db
      .select({
        id: schema.patient.id,
        name: searchPatientUser.name,
        mrn: schema.patient.mrn,
        email: searchPatientUser.email,
      })
      .from(schema.patient)
      .innerJoin(
        searchPatientUser,
        eq(schema.patient.userId, searchPatientUser.id),
      )
      .where(and(...patientConditions))
      .limit(6),
    db
      .select({
        id: schema.doctor.id,
        name: searchDoctorUser.name,
        specialisation: schema.doctor.specialisation,
      })
      .from(schema.doctor)
      .innerJoin(
        searchDoctorUser,
        eq(schema.doctor.userId, searchDoctorUser.id),
      )
      .where(and(...doctorConditions))
      .limit(6),
    db
      .select({
        id: schema.medicine.id,
        name: schema.medicine.name,
        form: schema.medicine.form,
      })
      .from(schema.medicine)
      .where(and(...medicineConditions))
      .limit(6),
  ]);

  const medicines = [];
  for (const medicine of medicineRows) {
    const batches = await db
      .select({
        quantity: schema.medicineBatch.quantity,
        expiryDate: schema.medicineBatch.expiryDate,
      })
      .from(schema.medicineBatch)
      .where(eq(schema.medicineBatch.medicineId, medicine.id));
    medicines.push({
      id: medicine.id,
      name: medicine.name,
      form: medicine.form,
      availableQuantity: batches
        .filter((batch) => batch.expiryDate >= today)
        .reduce((sum, batch) => sum + batch.quantity, 0),
    });
  }

  return { patients: patientRows, doctors: doctorRows, medicines };
}
