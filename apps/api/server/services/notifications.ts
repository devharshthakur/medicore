import { randomUUID } from 'node:crypto';

import { sendLocalMail } from '@medcore/auth/mail';
import { db, schema } from '@medcore/db';
import type { NotificationDto } from '@medcore/shared/types';
import { and, desc, eq, gt, gte, inArray, isNull, lte } from 'drizzle-orm';

import type { AuthContext } from '#utils/session.ts';

export interface NotifyInput {
  hospitalId: string | null;
  recipientIds: string[];
  type: string;
  title: string;
  body: string;
  link?: string | null;
  entityType?: string | null;
  entityId?: string | null;
}

export async function notifyUsers(input: NotifyInput): Promise<number> {
  const recipientIds = [...new Set(input.recipientIds.filter(Boolean))];
  if (recipientIds.length === 0) {
    return 0;
  }

  const recipients = await db
    .select({
      id: schema.user.id,
      email: schema.user.email,
      name: schema.user.name,
    })
    .from(schema.user)
    .where(inArray(schema.user.id, recipientIds));

  const byId = new Map(recipients.map((user) => [user.id, user]));

  let created = 0;
  for (const recipientId of recipientIds) {
    const recipient = byId.get(recipientId);
    if (!recipient) {
      continue;
    }
    const notificationId = randomUUID();
    await db.insert(schema.notification).values({
      id: notificationId,
      hospitalId: input.hospitalId,
      recipientId,
      type: input.type,
      title: input.title,
      body: input.body,
      link: input.link ?? null,
      entityType: input.entityType ?? null,
      entityId: input.entityId ?? null,
    });
    created += 1;

    try {
      await sendLocalMail({
        to: recipient.email,
        subject: input.title,
        text: input.body,
      });
      await db
        .update(schema.notification)
        .set({ emailSentAt: new Date() })
        .where(eq(schema.notification.id, notificationId));
    } catch (error) {
      await db
        .update(schema.notification)
        .set({
          emailError:
            error instanceof Error
              ? error.message.slice(0, 500)
              : 'Email delivery failed',
        })
        .where(eq(schema.notification.id, notificationId));
    }
  }

  return created;
}

export async function notifySafely(input: NotifyInput): Promise<void> {
  try {
    await notifyUsers(input);
  } catch {
    // Notifications must never break the primary clinical/billing flow.
  }
}

export async function recipientsInHospitalByRoles(
  hospitalId: string,
  roles: string[],
): Promise<string[]> {
  const all = await db
    .select({ id: schema.user.id, role: schema.user.role })
    .from(schema.user)
    .where(eq(schema.user.hospitalId, hospitalId));
  return all.filter((user) => roles.includes(user.role)).map((user) => user.id);
}

export async function listMyNotifications(
  actor: AuthContext,
  options: { unreadOnly?: boolean; limit?: number },
): Promise<{ notifications: NotificationDto[]; unreadCount: number }> {
  const conditions = [eq(schema.notification.recipientId, actor.user.id)];
  if (options.unreadOnly) {
    conditions.push(isNull(schema.notification.readAt));
  }

  const [rows, unreadRows] = await Promise.all([
    db
      .select()
      .from(schema.notification)
      .where(and(...conditions))
      .orderBy(desc(schema.notification.createdAt))
      .limit(options.limit ?? 100),
    db
      .select({ id: schema.notification.id })
      .from(schema.notification)
      .where(
        and(
          eq(schema.notification.recipientId, actor.user.id),
          isNull(schema.notification.readAt),
        ),
      ),
  ]);

  return {
    notifications: rows.map((row) => ({
      id: row.id,
      type: row.type,
      title: row.title,
      body: row.body,
      link: row.link,
      entityType: row.entityType,
      entityId: row.entityId,
      readAt: row.readAt,
      createdAt: row.createdAt,
    })),
    unreadCount: unreadRows.length,
  };
}

export async function markNotificationRead(
  actor: AuthContext,
  notificationId: string,
): Promise<void> {
  await db
    .update(schema.notification)
    .set({ readAt: new Date() })
    .where(
      and(
        eq(schema.notification.id, notificationId),
        eq(schema.notification.recipientId, actor.user.id),
        isNull(schema.notification.readAt),
      ),
    );
}

export async function markAllNotificationsRead(
  actor: AuthContext,
): Promise<void> {
  await db
    .update(schema.notification)
    .set({ readAt: new Date() })
    .where(
      and(
        eq(schema.notification.recipientId, actor.user.id),
        isNull(schema.notification.readAt),
      ),
    );
}

export async function runReminderScan(now = new Date()): Promise<number> {
  const lookahead = new Date(now.getTime() + 25 * 60 * 60 * 1000);
  const appointments = await db
    .select({
      id: schema.appointment.id,
      hospitalId: schema.appointment.hospitalId,
      startsAt: schema.appointment.startsAt,
      patientId: schema.appointment.patientId,
      doctorId: schema.appointment.doctorId,
    })
    .from(schema.appointment)
    .where(
      and(
        isNull(schema.appointment.deletedAt),
        eq(schema.appointment.status, 'confirmed'),
      ),
    );

  let sent = 0;
  for (const appointment of appointments) {
    const diffMs = appointment.startsAt.getTime() - now.getTime();
    if (diffMs <= 0 || diffMs > lookahead.getTime() - now.getTime()) {
      continue;
    }
    const windowLabel =
      diffMs <= 60 * 60 * 1000 ? 'in about 1 hour' : 'in about 24 hours';
    const dedupeType =
      diffMs <= 60 * 60 * 1000
        ? 'appointment.reminder.1h'
        : 'appointment.reminder.24h';

    const [patientUser] = await db
      .select({ userId: schema.patient.userId })
      .from(schema.patient)
      .where(eq(schema.patient.id, appointment.patientId))
      .limit(1);
    const [doctorUser] = await db
      .select({ userId: schema.doctor.userId })
      .from(schema.doctor)
      .where(eq(schema.doctor.id, appointment.doctorId))
      .limit(1);

    for (const recipientId of [patientUser?.userId, doctorUser?.userId].filter(
      (value): value is string => Boolean(value),
    )) {
      const [existing] = await db
        .select({ id: schema.notification.id })
        .from(schema.notification)
        .where(
          and(
            eq(schema.notification.recipientId, recipientId),
            eq(schema.notification.type, dedupeType),
            eq(schema.notification.entityId, appointment.id),
          ),
        )
        .limit(1);
      if (existing) {
        continue;
      }
      await notifySafely({
        hospitalId: appointment.hospitalId,
        recipientIds: [recipientId],
        type: dedupeType,
        title: 'Appointment reminder',
        body: `Reminder: your appointment starts ${windowLabel}.`,
        link: '/appointments',
        entityType: 'appointment',
        entityId: appointment.id,
      });
      sent += 1;
    }
  }
  return sent;
}

export async function runExpiryScan(now = new Date()): Promise<number> {
  const today = now.toISOString().slice(0, 10);
  const horizon = new Date(now.getTime() + 30 * 86_400_000)
    .toISOString()
    .slice(0, 10);
  const dayStart = new Date(`${today}T00:00:00.000Z`);

  const expiring = await db
    .select({
      id: schema.medicineBatch.id,
      hospitalId: schema.medicineBatch.hospitalId,
      batchNumber: schema.medicineBatch.batchNumber,
      expiryDate: schema.medicineBatch.expiryDate,
      medicineName: schema.medicine.name,
    })
    .from(schema.medicineBatch)
    .innerJoin(
      schema.medicine,
      eq(schema.medicineBatch.medicineId, schema.medicine.id),
    )
    .where(
      and(
        gte(schema.medicineBatch.expiryDate, today),
        lte(schema.medicineBatch.expiryDate, horizon),
        gt(schema.medicineBatch.quantity, 0),
      ),
    );

  const byHospital = new Map<string, typeof expiring>();
  for (const batch of expiring) {
    const list = byHospital.get(batch.hospitalId) ?? [];
    list.push(batch);
    byHospital.set(batch.hospitalId, list);
  }

  let sent = 0;
  for (const [hospitalId, batches] of byHospital) {
    const recipients = await recipientsInHospitalByRoles(hospitalId, [
      'pharmacist',
      'hospital-admin',
    ]);
    for (const batch of batches) {
      for (const recipientId of recipients) {
        const [existing] = await db
          .select({ id: schema.notification.id })
          .from(schema.notification)
          .where(
            and(
              eq(schema.notification.recipientId, recipientId),
              eq(schema.notification.type, 'expiry.warning'),
              eq(schema.notification.entityId, batch.id),
              gte(schema.notification.createdAt, dayStart),
            ),
          )
          .limit(1);
        if (existing) {
          continue;
        }
        await notifySafely({
          hospitalId,
          recipientIds: [recipientId],
          type: 'expiry.warning',
          title: 'Medicine expiring soon',
          body: `${batch.medicineName} batch ${batch.batchNumber} expires on ${batch.expiryDate}.`,
          link: '/pharmacy',
          entityType: 'medicine_batch',
          entityId: batch.id,
        });
        sent += 1;
      }
    }
  }
  return sent;
}
