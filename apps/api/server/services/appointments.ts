import { randomUUID } from 'node:crypto';

import { parseDateTime } from '@internationalized/date';
import { db, schema, writeAudit } from '@medcore/db';
import type {
  AppointmentSlotsQuery,
  BookAppointmentInput,
  ListAppointmentsQuery,
  UpdateAppointmentStatusInput,
} from '@medcore/shared/schemas';
import { and, asc, eq, exists, inArray, isNull, lt, gt, or } from 'drizzle-orm';

import { AppError } from '#errors/app.ts';
import { requirePermission } from '#utils/permissions.ts';
import {
  requireHospitalScope,
  type AuthContext,
  type RequestMeta,
} from '#utils/session.ts';

import { buildAppointmentSlots } from './appointment-slots.ts';
import { resolveScopedHospitalId } from './clinical-helpers.ts';
import { notifySafely } from './notifications.ts';

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];
type Slot = { startsAt: Date; endsAt: Date };
const activeStatuses = ['pending', 'confirmed', 'in_progress'] as const;

function unavailable(): never {
  throw new AppError({
    status: 409,
    code: 'SLOT_UNAVAILABLE',
    message: 'This appointment slot is unavailable',
  });
}

async function bookingContext(
  tx: Transaction,
  actor: AuthContext,
  input: AppointmentSlotsQuery,
) {
  requireHospitalScope(actor, input.hospitalId);
  const [hospital] = await tx
    .select()
    .from(schema.hospital)
    .where(eq(schema.hospital.id, input.hospitalId))
    .limit(1)
    .for('share');
  if (!hospital || hospital.status !== 'verified') {
    throw new AppError({
      status: 404,
      code: 'HOSPITAL_NOT_FOUND',
      message: 'Active hospital not found',
    });
  }

  const [doctor] = await tx
    .select()
    .from(schema.doctor)
    .where(
      and(
        eq(schema.doctor.id, input.doctorId),
        eq(schema.doctor.hospitalId, input.hospitalId),
        isNull(schema.doctor.deletedAt),
      ),
    )
    .limit(1)
    .for('update');
  if (!doctor) {
    throw new AppError({
      status: 404,
      code: 'DOCTOR_NOT_FOUND',
      message: 'Doctor not found',
    });
  }

  const patientConditions = [
    eq(schema.patient.hospitalId, input.hospitalId),
    isNull(schema.patient.deletedAt),
  ];
  if (actor.user.role === 'patient') {
    patientConditions.push(eq(schema.patient.userId, actor.user.id));
    if (input.patientId) {
      patientConditions.push(eq(schema.patient.id, input.patientId));
    }
  } else if (input.patientId) {
    patientConditions.push(eq(schema.patient.id, input.patientId));
  }

  const needsPatient = actor.user.role === 'patient' || !!input.patientId;
  const [patient] = needsPatient
    ? await tx
        .select()
        .from(schema.patient)
        .where(and(...patientConditions))
        .limit(1)
        .for('update')
    : [];
  if (needsPatient && !patient) {
    throw new AppError({
      status: 404,
      code: 'PATIENT_NOT_FOUND',
      message: 'Patient not found',
    });
  }

  const [relationship] = await tx
    .select({ id: schema.department.id })
    .from(schema.doctorDepartment)
    .innerJoin(
      schema.department,
      eq(schema.doctorDepartment.departmentId, schema.department.id),
    )
    .innerJoin(schema.user, eq(schema.user.id, doctor.userId))
    .where(
      and(
        eq(schema.doctorDepartment.doctorId, doctor.id),
        eq(schema.doctorDepartment.departmentId, input.departmentId),
        eq(schema.doctorDepartment.hospitalId, input.hospitalId),
        eq(schema.department.hospitalId, input.hospitalId),
        eq(schema.department.isActive, true),
        eq(schema.user.role, 'doctor'),
        eq(schema.user.hospitalId, input.hospitalId),
        or(isNull(schema.user.banned), eq(schema.user.banned, false)),
      ),
    )
    .limit(1)
    .for('share');
  if (!relationship) {
    throw new AppError({
      status: 400,
      code: 'DOCTOR_DEPARTMENT_INVALID',
      message: 'Doctor and department must be active and linked',
    });
  }

  if (patient) {
    const [patientUser] = await tx
      .select({ id: schema.user.id })
      .from(schema.user)
      .where(
        and(
          eq(schema.user.id, patient.userId),
          eq(schema.user.role, 'patient'),
          eq(schema.user.hospitalId, input.hospitalId),
          or(isNull(schema.user.banned), eq(schema.user.banned, false)),
        ),
      )
      .limit(1)
      .for('share');
    if (!patientUser) {
      throw new AppError({
        status: 400,
        code: 'PATIENT_USER_INVALID',
        message: 'Patient must be active in this hospital',
      });
    }
  }
  return { hospital, doctor, patient };
}

async function availableSlots(
  tx: Transaction,
  input: AppointmentSlotsQuery,
  timeZone: string,
  patientId?: string,
): Promise<Slot[]> {
  const rules = await tx
    .select()
    .from(schema.doctorAvailability)
    .where(
      and(
        eq(schema.doctorAvailability.hospitalId, input.hospitalId),
        eq(schema.doctorAvailability.doctorId, input.doctorId),
        eq(schema.doctorAvailability.departmentId, input.departmentId),
      ),
    );
  const slots = buildAppointmentSlots(input.date, timeZone, rules, new Date());
  if (!slots.length) return [];
  const conflicts = await tx
    .select({
      startsAt: schema.appointment.startsAt,
      endsAt: schema.appointment.endsAt,
    })
    .from(schema.appointment)
    .where(
      and(
        isNull(schema.appointment.deletedAt),
        inArray(schema.appointment.status, activeStatuses),
        lt(schema.appointment.startsAt, slots[slots.length - 1]!.endsAt),
        gt(schema.appointment.endsAt, slots[0]!.startsAt),
        patientId
          ? or(
              eq(schema.appointment.doctorId, input.doctorId),
              eq(schema.appointment.patientId, patientId),
            )
          : eq(schema.appointment.doctorId, input.doctorId),
      ),
    );
  return slots.filter(
    (slot) =>
      !conflicts.some(
        (conflict) =>
          conflict.startsAt < slot.endsAt && conflict.endsAt > slot.startsAt,
      ),
  );
}

export async function discoverAppointmentSlots(
  actor: AuthContext,
  input: AppointmentSlotsQuery,
) {
  requirePermission(actor, 'appointments.slots');
  return db.transaction(async (tx) => {
    const { hospital, patient } = await bookingContext(tx, actor, input);
    return {
      timeZone: hospital.timeZone,
      slots: await availableSlots(tx, input, hospital.timeZone, patient?.id),
    };
  });
}

export async function bookAppointment(
  actor: AuthContext,
  input: BookAppointmentInput,
  meta: RequestMeta,
) {
  requirePermission(actor, 'appointments.book');
  if (input.isEmergency && actor.user.role !== 'receptionist') {
    throw new AppError({
      status: 403,
      code: 'FORBIDDEN',
      message: 'Forbidden',
    });
  }
  if (actor.user.role === 'receptionist' && !input.patientId) {
    throw new AppError({
      status: 400,
      code: 'BAD_REQUEST',
      message: 'Patient is required',
    });
  }
  const created = await db.transaction(async (tx) => {
    const { hospital, patient } = await bookingContext(tx, actor, input);
    if (!patient) unavailable();
    let slot: Slot;
    try {
      const local = parseDateTime(`${input.date}T${input.time}`);
      const startsAt = local.toDate(hospital.timeZone, 'reject');
      if (startsAt <= new Date()) unavailable();
      if (input.isEmergency) {
        if (!input.durationMinutes) {
          throw new AppError({
            status: 400,
            code: 'BAD_REQUEST',
            message: 'Emergency duration is required',
          });
        }
        const endsAt = local
          .add({ minutes: input.durationMinutes })
          .toDate(hospital.timeZone, 'reject');
        if (
          endsAt.getTime() - startsAt.getTime() !==
          input.durationMinutes * 60_000
        ) {
          unavailable();
        }
        slot = { startsAt, endsAt };
      } else {
        const slots = await availableSlots(
          tx,
          input,
          hospital.timeZone,
          patient.id,
        );
        const match = slots.find(
          (item) => item.startsAt.getTime() === startsAt.getTime(),
        );
        if (!match) unavailable();
        slot = match;
      }
    } catch (error) {
      if (error instanceof RangeError) unavailable();
      throw error;
    }

    const [conflict] = await tx
      .select({ id: schema.appointment.id })
      .from(schema.appointment)
      .where(
        and(
          isNull(schema.appointment.deletedAt),
          inArray(schema.appointment.status, activeStatuses),
          lt(schema.appointment.startsAt, slot.endsAt),
          gt(schema.appointment.endsAt, slot.startsAt),
          or(
            eq(schema.appointment.doctorId, input.doctorId),
            eq(schema.appointment.patientId, patient.id),
          ),
        ),
      )
      .limit(1);
    if (conflict) unavailable();

    const [appointment] = await tx
      .insert(schema.appointment)
      .values({
        id: randomUUID(),
        hospitalId: input.hospitalId,
        doctorId: input.doctorId,
        patientId: patient.id,
        departmentId: input.departmentId,
        ...slot,
        isEmergency: input.isEmergency,
      })
      .returning();
    await writeAudit(
      {
        actorId: actor.user.id,
        hospitalId: input.hospitalId,
        action: 'appointment.create',
        entityType: 'appointment',
        entityId: appointment!.id,
        ...meta,
        metadata: { isEmergency: input.isEmergency },
      },
      tx,
    );
    return appointment!;
  });

  const [doctorRow] = await db
    .select({ userId: schema.doctor.userId })
    .from(schema.doctor)
    .where(eq(schema.doctor.id, created.doctorId))
    .limit(1);
  const [patientRow] = await db
    .select({ userId: schema.patient.userId })
    .from(schema.patient)
    .where(eq(schema.patient.id, created.patientId))
    .limit(1);
  const when = created.startsAt.toLocaleString('en-GB');
  if (created.isEmergency) {
    await notifySafely({
      hospitalId: created.hospitalId,
      recipientIds: [doctorRow?.userId ?? ''],
      type: 'emergency_appointment',
      title: 'Emergency appointment',
      body: `An emergency appointment was created for ${when}.`,
      link: '/appointments',
      entityType: 'appointment',
      entityId: created.id,
    });
  } else {
    await notifySafely({
      hospitalId: created.hospitalId,
      recipientIds: [patientRow?.userId ?? '', doctorRow?.userId ?? ''],
      type: 'appointment.confirmed',
      title: 'Appointment booked',
      body: `Your appointment is booked for ${when}.`,
      link: '/appointments',
      entityType: 'appointment',
      entityId: created.id,
    });
  }
  return created;
}

export async function listAppointments(
  actor: AuthContext,
  query: ListAppointmentsQuery,
) {
  requirePermission(actor, 'appointments.list');
  const hospitalId = resolveScopedHospitalId(actor, query.hospitalId);
  const conditions = [isNull(schema.appointment.deletedAt)];
  if (hospitalId) {
    conditions.push(eq(schema.appointment.hospitalId, hospitalId));
  }
  if (actor.user.role === 'patient') {
    conditions.push(
      exists(
        db
          .select({ id: schema.patient.id })
          .from(schema.patient)
          .where(
            and(
              eq(schema.patient.id, schema.appointment.patientId),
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
              eq(schema.doctor.id, schema.appointment.doctorId),
              eq(schema.doctor.userId, actor.user.id),
            ),
          ),
      ),
    );
  }
  return db
    .select()
    .from(schema.appointment)
    .where(and(...conditions))
    .orderBy(asc(schema.appointment.startsAt));
}

export async function updateAppointmentStatus(
  actor: AuthContext,
  appointmentId: string,
  input: UpdateAppointmentStatusInput,
  meta: RequestMeta,
) {
  requirePermission(actor, 'appointments.status');
  const hospitalId = resolveScopedHospitalId(actor);
  const updated = await db.transaction(async (tx) => {
    const [appointment] = await tx
      .select()
      .from(schema.appointment)
      .where(
        and(
          eq(schema.appointment.id, appointmentId),
          isNull(schema.appointment.deletedAt),
          hospitalId
            ? eq(schema.appointment.hospitalId, hospitalId)
            : undefined,
        ),
      )
      .limit(1)
      .for('update');
    if (!appointment) {
      throw new AppError({
        status: 404,
        code: 'NOT_FOUND',
        message: 'Appointment not found',
      });
    }
    if (actor.user.role === 'patient' || actor.user.role === 'doctor') {
      const [owner] =
        actor.user.role === 'patient'
          ? await tx
              .select({ userId: schema.patient.userId })
              .from(schema.patient)
              .where(eq(schema.patient.id, appointment.patientId))
              .limit(1)
          : await tx
              .select({ userId: schema.doctor.userId })
              .from(schema.doctor)
              .where(eq(schema.doctor.id, appointment.doctorId))
              .limit(1);
      if (owner?.userId !== actor.user.id) {
        throw new AppError({
          status: 404,
          code: 'NOT_FOUND',
          message: 'Appointment not found',
        });
      }
    }
    const next: Record<string, readonly string[]> = {
      pending: ['confirmed', 'cancelled', 'no_show'],
      confirmed: ['cancelled', 'no_show'],
      in_progress: ['completed', 'cancelled', 'no_show'],
    };
    if (
      !next[appointment.status]?.includes(input.status) ||
      (actor.user.role === 'patient' &&
        (input.status !== 'cancelled' ||
          !['pending', 'confirmed'].includes(appointment.status) ||
          appointment.startsAt <= new Date()))
    ) {
      throw new AppError({
        status: 409,
        code: 'CONFLICT',
        message: 'Appointment status transition is not allowed',
      });
    }
    const [updated] = await tx
      .update(schema.appointment)
      .set({ status: input.status })
      .where(eq(schema.appointment.id, appointment.id))
      .returning();
    await writeAudit(
      {
        actorId: actor.user.id,
        hospitalId: appointment.hospitalId,
        action: 'appointment.status.update',
        entityType: 'appointment',
        entityId: appointment.id,
        ...meta,
        metadata: { previousStatus: appointment.status, status: input.status },
      },
      tx,
    );
    return updated!;
  });

  const [patientRow] = await db
    .select({ userId: schema.patient.userId })
    .from(schema.patient)
    .where(eq(schema.patient.id, updated.patientId))
    .limit(1);
  const [doctorRow] = await db
    .select({ userId: schema.doctor.userId })
    .from(schema.doctor)
    .where(eq(schema.doctor.id, updated.doctorId))
    .limit(1);
  const recipients =
    actor.user.role === 'patient'
      ? [doctorRow?.userId ?? '']
      : [patientRow?.userId ?? ''];
  await notifySafely({
    hospitalId: updated.hospitalId,
    recipientIds: recipients,
    type:
      updated.status === 'cancelled'
        ? 'appointment.cancelled'
        : 'appointment.confirmed',
    title: 'Appointment updated',
    body: `Appointment status changed to ${updated.status.replaceAll('_', ' ')}.`,
    link: '/appointments',
    entityType: 'appointment',
    entityId: updated.id,
  });
  return updated;
}
