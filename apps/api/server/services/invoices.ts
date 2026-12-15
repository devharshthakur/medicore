import { randomUUID } from 'node:crypto';

import { sendLocalMail } from '@medcore/auth/mail';
import { db, schema, writeAudit, type Database } from '@medcore/db';
import type {
  AppointmentStatus,
  InvoiceCurrency,
  InvoiceItemSource,
  InvoiceStatus,
} from '@medcore/shared/constants';
import type {
  CreateInvoiceInput,
  ListInvoicesQuery,
  ReplaceInvoiceItemsInput,
} from '@medcore/shared/schemas';
import type {
  BillingVisitsResponse,
  InvoiceDto,
  InvoiceItemDto,
  InvoicesResponse,
  SuggestedChargeDto,
  SuggestedChargesResponse,
} from '@medcore/shared/types';
import {
  and,
  asc,
  desc,
  eq,
  exists,
  inArray,
  isNotNull,
  isNull,
  or,
  type SQL,
} from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import PDFDocument from 'pdfkit';

import { AppError } from '#errors/app.ts';
import { notifySafely } from '#services/notifications.ts';
import { requirePermission } from '#utils/permissions.ts';
import type { AuthContext, RequestMeta } from '#utils/session.ts';

type Reader = Pick<Database, 'select'>;
const EDITABLE_APPOINTMENT_STATUSES = ['in_progress', 'completed'] as const;

const patientUser = alias(schema.user, 'invoice_patient_user');
const doctorUser = alias(schema.user, 'invoice_doctor_user');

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

function isEditableStatus(status: string): boolean {
  return (EDITABLE_APPOINTMENT_STATUSES as readonly string[]).includes(status);
}

const invoiceColumns = {
  id: schema.invoice.id,
  hospitalId: schema.invoice.hospitalId,
  appointmentId: schema.invoice.appointmentId,
  patientId: schema.invoice.patientId,
  patientName: patientUser.name,
  patientMrn: schema.patient.mrn,
  doctorName: doctorUser.name,
  appointmentStartsAt: schema.appointment.startsAt,
  appointmentStatus: schema.appointment.status,
  currency: schema.invoice.currency,
  status: schema.invoice.status,
  totalMinor: schema.invoice.totalMinor,
  finalizedAt: schema.invoice.finalizedAt,
  paidAt: schema.invoice.paidAt,
  receiptSentAt: schema.invoice.receiptSentAt,
  createdAt: schema.invoice.createdAt,
  updatedAt: schema.invoice.updatedAt,
};

type InvoiceRow = {
  id: string;
  hospitalId: string;
  appointmentId: string;
  patientId: string;
  patientName: string;
  patientMrn: string;
  doctorName: string;
  appointmentStartsAt: Date;
  appointmentStatus: AppointmentStatus;
  currency: string;
  status: InvoiceStatus;
  totalMinor: number;
  finalizedAt: Date | null;
  paidAt: Date | null;
  receiptSentAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

async function loadItems(
  executor: Reader,
  invoiceIds: string[],
): Promise<Map<string, InvoiceItemDto[]>> {
  const grouped = new Map<string, InvoiceItemDto[]>();

  if (invoiceIds.length === 0) {
    return grouped;
  }

  const rows = await executor
    .select({
      id: schema.invoiceItem.id,
      invoiceId: schema.invoiceItem.invoiceId,
      description: schema.invoiceItem.description,
      sourceType: schema.invoiceItem.sourceType,
      sourceId: schema.invoiceItem.sourceId,
      quantity: schema.invoiceItem.quantity,
      unitPriceMinor: schema.invoiceItem.unitPriceMinor,
      amountMinor: schema.invoiceItem.amountMinor,
      position: schema.invoiceItem.position,
    })
    .from(schema.invoiceItem)
    .where(inArray(schema.invoiceItem.invoiceId, invoiceIds))
    .orderBy(asc(schema.invoiceItem.position));

  for (const row of rows) {
    const items = grouped.get(row.invoiceId) ?? [];
    items.push({
      id: row.id,
      description: row.description,
      sourceType: row.sourceType as InvoiceItemSource,
      sourceId: row.sourceId,
      quantity: row.quantity,
      unitPriceMinor: row.unitPriceMinor,
      amountMinor: row.amountMinor,
      position: row.position,
    });
    grouped.set(row.invoiceId, items);
  }

  return grouped;
}

function toInvoiceDto(row: InvoiceRow, items: InvoiceItemDto[]): InvoiceDto {
  return {
    id: row.id,
    hospitalId: row.hospitalId,
    appointmentId: row.appointmentId,
    patientId: row.patientId,
    patientName: row.patientName,
    patientMrn: row.patientMrn,
    doctorName: row.doctorName,
    appointmentStartsAt: row.appointmentStartsAt,
    appointmentStatus: row.appointmentStatus,
    currency: row.currency as InvoiceCurrency,
    status: row.status as InvoiceStatus,
    totalMinor: row.totalMinor,
    items,
    finalizedAt: row.finalizedAt,
    paidAt: row.paidAt,
    receiptSentAt: row.receiptSentAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function invoiceRows(executor: Reader, conditions: SQL[]) {
  return executor
    .select(invoiceColumns)
    .from(schema.invoice)
    .innerJoin(schema.patient, eq(schema.invoice.patientId, schema.patient.id))
    .innerJoin(patientUser, eq(schema.patient.userId, patientUser.id))
    .innerJoin(
      schema.appointment,
      eq(schema.invoice.appointmentId, schema.appointment.id),
    )
    .innerJoin(schema.doctor, eq(schema.appointment.doctorId, schema.doctor.id))
    .innerJoin(doctorUser, eq(schema.doctor.userId, doctorUser.id))
    .where(and(...conditions))
    .orderBy(desc(schema.appointment.startsAt));
}

async function decorate(
  executor: Reader,
  rows: InvoiceRow[],
): Promise<InvoiceDto[]> {
  const items = await loadItems(
    executor,
    rows.map((row) => row.id),
  );

  return rows.map((row) => toInvoiceDto(row, items.get(row.id) ?? []));
}

async function loadInvoiceDto(
  executor: Reader,
  invoiceId: string,
): Promise<InvoiceDto> {
  const rows = await invoiceRows(executor, [
    eq(schema.invoice.id, invoiceId),
  ]).limit(1);

  if (!rows[0]) {
    notFound('Invoice not found');
  }

  const [invoice] = await decorate(executor, rows);
  return invoice!;
}

export async function listBillingVisits(
  actor: AuthContext,
): Promise<BillingVisitsResponse> {
  requirePermission(actor, 'billing.visits');
  const hospitalId = requireHospitalId(actor);

  const rows = await db
    .select({
      appointmentId: schema.appointment.id,
      patientId: schema.appointment.patientId,
      patientName: patientUser.name,
      patientMrn: schema.patient.mrn,
      doctorName: doctorUser.name,
      appointmentStartsAt: schema.appointment.startsAt,
      appointmentStatus: schema.appointment.status,
      invoiceId: schema.invoice.id,
      invoiceStatus: schema.invoice.status,
      totalMinor: schema.invoice.totalMinor,
    })
    .from(schema.appointment)
    .innerJoin(
      schema.patient,
      eq(schema.appointment.patientId, schema.patient.id),
    )
    .innerJoin(patientUser, eq(schema.patient.userId, patientUser.id))
    .innerJoin(schema.doctor, eq(schema.appointment.doctorId, schema.doctor.id))
    .innerJoin(doctorUser, eq(schema.doctor.userId, doctorUser.id))
    .leftJoin(
      schema.invoice,
      and(
        eq(schema.invoice.appointmentId, schema.appointment.id),
        eq(schema.invoice.hospitalId, hospitalId),
      ),
    )
    .where(
      and(
        eq(schema.appointment.hospitalId, hospitalId),
        isNull(schema.appointment.deletedAt),
        or(
          inArray(schema.appointment.status, EDITABLE_APPOINTMENT_STATUSES),
          isNotNull(schema.invoice.id),
        ),
      ),
    )
    .orderBy(desc(schema.appointment.startsAt))
    .limit(100);

  return {
    visits: rows.map((row) => ({
      appointmentId: row.appointmentId,
      patientId: row.patientId,
      patientName: row.patientName,
      patientMrn: row.patientMrn,
      doctorName: row.doctorName,
      appointmentStartsAt: row.appointmentStartsAt,
      appointmentStatus: row.appointmentStatus,
      invoiceId: row.invoiceId,
      invoiceStatus: row.invoiceStatus,
      totalMinor: row.totalMinor,
    })),
  };
}

export async function listInvoices(
  actor: AuthContext,
  query: ListInvoicesQuery,
): Promise<InvoicesResponse> {
  requirePermission(actor, 'invoices.list');

  const conditions: SQL[] = [];

  if (actor.user.role === 'patient') {
    conditions.push(eq(patientUser.id, actor.user.id));
    conditions.push(inArray(schema.invoice.status, ['finalized', 'paid']));
  } else {
    conditions.push(eq(schema.invoice.hospitalId, requireHospitalId(actor)));
    if (query.patientId) {
      conditions.push(eq(schema.invoice.patientId, query.patientId));
    }
  }

  const rows = await invoiceRows(db, conditions).limit(100);
  return { invoices: await decorate(db, rows) };
}

export async function getInvoice(
  actor: AuthContext,
  invoiceId: string,
): Promise<InvoiceDto> {
  requirePermission(actor, 'invoices.read');

  const conditions: SQL[] = [eq(schema.invoice.id, invoiceId)];

  if (actor.user.role === 'patient') {
    conditions.push(eq(patientUser.id, actor.user.id));
    conditions.push(inArray(schema.invoice.status, ['finalized', 'paid']));
  } else {
    conditions.push(eq(schema.invoice.hospitalId, requireHospitalId(actor)));
  }

  const rows = await invoiceRows(db, conditions).limit(1);

  if (!rows[0]) {
    notFound('Invoice not found');
  }

  const [invoice] = await decorate(db, rows);
  return invoice!;
}

export async function createInvoice(
  actor: AuthContext,
  input: CreateInvoiceInput,
  meta: RequestMeta,
): Promise<InvoiceDto> {
  requirePermission(actor, 'invoices.create');
  const hospitalId = requireHospitalId(actor);

  const invoiceId = await db.transaction(async (tx) => {
    const [appointment] = await tx
      .select()
      .from(schema.appointment)
      .where(
        and(
          eq(schema.appointment.id, input.appointmentId),
          eq(schema.appointment.hospitalId, hospitalId),
          isNull(schema.appointment.deletedAt),
        ),
      )
      .limit(1)
      .for('update');

    if (!appointment) {
      notFound('Appointment not found');
    }

    if (!isEditableStatus(appointment.status)) {
      conflict('Billing is only available for in-progress or completed visits');
    }

    const [existing] = await tx
      .select({ id: schema.invoice.id })
      .from(schema.invoice)
      .where(eq(schema.invoice.appointmentId, appointment.id))
      .limit(1);

    if (existing) {
      conflict('An invoice already exists for this visit');
    }

    const [created] = await tx
      .insert(schema.invoice)
      .values({
        id: randomUUID(),
        hospitalId,
        appointmentId: appointment.id,
        patientId: appointment.patientId,
      })
      .returning({ id: schema.invoice.id });

    await writeAudit(
      {
        actorId: actor.user.id,
        hospitalId,
        action: 'invoice.create',
        entityType: 'invoice',
        entityId: created!.id,
        ...meta,
        metadata: { appointmentId: appointment.id },
      },
      tx,
    );

    return created!.id;
  });

  return loadInvoiceDto(db, invoiceId);
}

export async function replaceInvoiceItems(
  actor: AuthContext,
  invoiceId: string,
  input: ReplaceInvoiceItemsInput,
  meta: RequestMeta,
): Promise<InvoiceDto> {
  requirePermission(actor, 'invoices.update');
  const hospitalId = requireHospitalId(actor);

  await db.transaction(async (tx) => {
    const [invoice] = await tx
      .select()
      .from(schema.invoice)
      .where(
        and(
          eq(schema.invoice.id, invoiceId),
          eq(schema.invoice.hospitalId, hospitalId),
        ),
      )
      .limit(1)
      .for('update');

    if (!invoice) {
      notFound('Invoice not found');
    }

    if (invoice.status !== 'draft') {
      conflict('Finalized invoices cannot be changed');
    }

    const [appointment] = await tx
      .select({
        id: schema.appointment.id,
        status: schema.appointment.status,
      })
      .from(schema.appointment)
      .where(
        and(
          eq(schema.appointment.id, invoice.appointmentId),
          eq(schema.appointment.hospitalId, hospitalId),
          isNull(schema.appointment.deletedAt),
        ),
      )
      .limit(1)
      .for('update');

    if (!appointment || !isEditableStatus(appointment.status)) {
      conflict('Billing is read-only for cancelled or no-show visits');
    }

    const totalMinor = input.items.reduce(
      (sum, item) => sum + item.quantity * item.unitPriceMinor,
      0,
    );

    await tx
      .delete(schema.invoiceItem)
      .where(eq(schema.invoiceItem.invoiceId, invoice.id));

    if (input.items.length > 0) {
      await tx.insert(schema.invoiceItem).values(
        input.items.map((item, index) => ({
          id: randomUUID(),
          hospitalId,
          invoiceId: invoice.id,
          description: item.description,
          sourceType: item.sourceType ?? 'manual',
          sourceId: item.sourceId ?? null,
          quantity: item.quantity,
          unitPriceMinor: item.unitPriceMinor,
          amountMinor: item.quantity * item.unitPriceMinor,
          position: index,
        })),
      );
    }

    await tx
      .update(schema.invoice)
      .set({ totalMinor })
      .where(eq(schema.invoice.id, invoice.id));

    await writeAudit(
      {
        actorId: actor.user.id,
        hospitalId,
        action: 'invoice.update',
        entityType: 'invoice',
        entityId: invoice.id,
        ...meta,
        metadata: { itemCount: input.items.length, totalMinor },
      },
      tx,
    );
  });

  return loadInvoiceDto(db, invoiceId);
}

export async function finalizeInvoice(
  actor: AuthContext,
  invoiceId: string,
  meta: RequestMeta,
): Promise<InvoiceDto> {
  requirePermission(actor, 'invoices.finalize');
  const hospitalId = requireHospitalId(actor);

  await db.transaction(async (tx) => {
    const [invoice] = await tx
      .select()
      .from(schema.invoice)
      .where(
        and(
          eq(schema.invoice.id, invoiceId),
          eq(schema.invoice.hospitalId, hospitalId),
        ),
      )
      .limit(1)
      .for('update');

    if (!invoice) {
      notFound('Invoice not found');
    }

    if (invoice.status !== 'draft') {
      conflict('This invoice is already finalized');
    }

    const [appointment] = await tx
      .select({
        id: schema.appointment.id,
        status: schema.appointment.status,
      })
      .from(schema.appointment)
      .where(
        and(
          eq(schema.appointment.id, invoice.appointmentId),
          eq(schema.appointment.hospitalId, hospitalId),
          isNull(schema.appointment.deletedAt),
        ),
      )
      .limit(1)
      .for('update');

    if (!appointment || appointment.status !== 'completed') {
      conflict('Only a completed visit can be finalized');
    }

    const items = await tx
      .select({
        quantity: schema.invoiceItem.quantity,
        unitPriceMinor: schema.invoiceItem.unitPriceMinor,
      })
      .from(schema.invoiceItem)
      .where(eq(schema.invoiceItem.invoiceId, invoice.id));

    if (items.length === 0) {
      conflict('Add at least one charge before finalizing');
    }

    const totalMinor = items.reduce(
      (sum, item) => sum + item.quantity * item.unitPriceMinor,
      0,
    );

    await tx
      .update(schema.invoice)
      .set({
        status: 'finalized',
        totalMinor,
        finalizedAt: new Date(),
        finalizedById: actor.user.id,
      })
      .where(eq(schema.invoice.id, invoice.id));

    await writeAudit(
      {
        actorId: actor.user.id,
        hospitalId,
        action: 'invoice.finalize',
        entityType: 'invoice',
        entityId: invoice.id,
        ...meta,
        metadata: { totalMinor },
      },
      tx,
    );
  });

  const finalized = await loadInvoiceDto(db, invoiceId);
  const [finalizePatient] = await db
    .select({ userId: schema.patient.userId })
    .from(schema.patient)
    .where(eq(schema.patient.id, finalized.patientId))
    .limit(1);
  await notifySafely({
    hospitalId,
    recipientIds: [finalizePatient?.userId ?? ''],
    type: 'invoice.generated',
    title: 'Invoice generated',
    body: `Your invoice total is ${finalized.currency} ${(finalized.totalMinor / 100).toFixed(2)}.`,
    link: '/profile',
    entityType: 'invoice',
    entityId: finalized.id,
  });
  return finalized;
}

type ReceiptContext = {
  status: InvoiceStatus;
  totalMinor: number;
  currency: string;
  receiptSentAt: Date | null;
  patientName: string;
  patientEmail: string;
  hospitalName: string;
};

async function loadReceiptContext(
  invoiceId: string,
  hospitalId: string,
): Promise<ReceiptContext | null> {
  const [row] = await db
    .select({
      status: schema.invoice.status,
      totalMinor: schema.invoice.totalMinor,
      currency: schema.invoice.currency,
      receiptSentAt: schema.invoice.receiptSentAt,
      patientName: patientUser.name,
      patientEmail: patientUser.email,
      hospitalName: schema.organization.name,
    })
    .from(schema.invoice)
    .innerJoin(schema.patient, eq(schema.invoice.patientId, schema.patient.id))
    .innerJoin(patientUser, eq(schema.patient.userId, patientUser.id))
    .innerJoin(
      schema.organization,
      eq(schema.invoice.hospitalId, schema.organization.id),
    )
    .where(
      and(
        eq(schema.invoice.id, invoiceId),
        eq(schema.invoice.hospitalId, hospitalId),
      ),
    )
    .limit(1);

  return row ?? null;
}

async function claimReceipt(
  invoiceId: string,
  hospitalId: string,
): Promise<boolean> {
  const claimed = await db
    .update(schema.invoice)
    .set({ receiptSentAt: new Date() })
    .where(
      and(
        eq(schema.invoice.id, invoiceId),
        eq(schema.invoice.hospitalId, hospitalId),
        eq(schema.invoice.status, 'paid'),
        isNull(schema.invoice.receiptSentAt),
      ),
    )
    .returning({ id: schema.invoice.id });

  return claimed.length > 0;
}

async function releaseReceiptClaim(
  invoiceId: string,
  hospitalId: string,
): Promise<void> {
  await db
    .update(schema.invoice)
    .set({ receiptSentAt: null })
    .where(
      and(
        eq(schema.invoice.id, invoiceId),
        eq(schema.invoice.hospitalId, hospitalId),
        eq(schema.invoice.status, 'paid'),
      ),
    );
}

async function sendReceipt(
  actor: AuthContext,
  meta: RequestMeta,
  invoiceId: string,
  hospitalId: string,
  action: string,
): Promise<boolean> {
  const context = await loadReceiptContext(invoiceId, hospitalId);

  if (!context || context.status !== 'paid' || context.receiptSentAt) {
    return false;
  }

  if (!(await claimReceipt(invoiceId, hospitalId))) {
    return false;
  }

  const amount = (context.totalMinor / 100).toFixed(2);

  try {
    await sendLocalMail({
      to: context.patientEmail,
      subject: `Payment receipt from ${context.hospitalName}`,
      text: [
        `Hello ${context.patientName},`,
        '',
        `Thank you. ${context.hospitalName} received your cash payment.`,
        `Invoice: ${invoiceId}`,
        `Amount paid: ${context.currency} ${amount}`,
        '',
        'This receipt confirms your invoice is fully paid.',
      ].join('\n'),
    });
  } catch {
    await releaseReceiptClaim(invoiceId, hospitalId);
    return false;
  }

  await writeAudit({
    actorId: actor.user.id,
    hospitalId,
    action,
    entityType: 'invoice',
    entityId: invoiceId,
    ...meta,
    metadata: { amountMinor: context.totalMinor, currency: context.currency },
  });

  return true;
}

export async function recordCashPayment(
  actor: AuthContext,
  invoiceId: string,
  meta: RequestMeta,
): Promise<InvoiceDto> {
  requirePermission(actor, 'invoices.pay');
  const hospitalId = requireHospitalId(actor);

  await db.transaction(async (tx) => {
    const [invoice] = await tx
      .select()
      .from(schema.invoice)
      .where(
        and(
          eq(schema.invoice.id, invoiceId),
          eq(schema.invoice.hospitalId, hospitalId),
        ),
      )
      .limit(1)
      .for('update');

    if (!invoice) {
      notFound('Invoice not found');
    }

    if (invoice.status === 'paid') {
      conflict('This invoice has already been paid');
    }

    if (invoice.status !== 'finalized') {
      conflict('Only a finalized invoice can be paid');
    }

    if (invoice.totalMinor <= 0) {
      conflict('No payment is due for this invoice');
    }

    await tx
      .update(schema.invoice)
      .set({
        status: 'paid',
        paidAt: new Date(),
        paidById: actor.user.id,
      })
      .where(eq(schema.invoice.id, invoice.id));

    await writeAudit(
      {
        actorId: actor.user.id,
        hospitalId,
        action: 'invoice.payment.record',
        entityType: 'invoice',
        entityId: invoice.id,
        ...meta,
        metadata: {
          amountMinor: invoice.totalMinor,
          currency: invoice.currency,
          method: 'cash',
        },
      },
      tx,
    );
  });

  await sendReceipt(actor, meta, invoiceId, hospitalId, 'invoice.receipt.send');

  const paidInvoice = await loadInvoiceDto(db, invoiceId);
  const [paidPatient] = await db
    .select({ userId: schema.patient.userId })
    .from(schema.patient)
    .where(eq(schema.patient.id, paidInvoice.patientId))
    .limit(1);
  await notifySafely({
    hospitalId,
    recipientIds: [paidPatient?.userId ?? ''],
    type: 'payment.received',
    title: 'Payment received',
    body: `We received your payment of ${paidInvoice.currency} ${(paidInvoice.totalMinor / 100).toFixed(2)}.`,
    link: '/profile',
    entityType: 'invoice',
    entityId: paidInvoice.id,
  });
  return paidInvoice;
}

export async function resendInvoiceReceipt(
  actor: AuthContext,
  invoiceId: string,
  meta: RequestMeta,
): Promise<InvoiceDto> {
  requirePermission(actor, 'invoices.receipt.resend');
  const hospitalId = requireHospitalId(actor);

  const context = await loadReceiptContext(invoiceId, hospitalId);

  if (!context) {
    notFound('Invoice not found');
  }

  if (context.status !== 'paid') {
    conflict('Receipts are available only for paid invoices');
  }

  if (context.receiptSentAt) {
    conflict('The receipt has already been sent');
  }

  const sent = await sendReceipt(
    actor,
    meta,
    invoiceId,
    hospitalId,
    'invoice.receipt.resend',
  );

  if (!sent) {
    throw new AppError({
      status: 502,
      code: 'INTERNAL_ERROR',
      message: 'Receipt email could not be sent. The invoice remains paid.',
    });
  }

  return loadInvoiceDto(db, invoiceId);
}

export async function listSuggestedCharges(
  actor: AuthContext,
  appointmentId: string,
): Promise<SuggestedChargesResponse> {
  requirePermission(actor, 'billing.charges');
  const hospitalId = requireHospitalId(actor);

  const [appointment] = await db
    .select()
    .from(schema.appointment)
    .where(
      and(
        eq(schema.appointment.id, appointmentId),
        eq(schema.appointment.hospitalId, hospitalId),
        isNull(schema.appointment.deletedAt),
      ),
    )
    .limit(1);
  if (!appointment) {
    notFound('Appointment not found');
  }

  const charges: SuggestedChargeDto[] = [];

  const [doctor] = await db
    .select({
      id: schema.doctor.id,
      consultationFeeCents: schema.doctor.consultationFeeCents,
    })
    .from(schema.doctor)
    .where(eq(schema.doctor.id, appointment.doctorId))
    .limit(1);
  if (doctor && doctor.consultationFeeCents > 0) {
    charges.push({
      description: 'Consultation fee',
      quantity: 1,
      unitPriceMinor: doctor.consultationFeeCents,
      sourceType: 'consultation',
      sourceId: doctor.id,
    });
  }

  const [record] = await db
    .select({ id: schema.medicalRecord.id })
    .from(schema.medicalRecord)
    .where(eq(schema.medicalRecord.appointmentId, appointment.id))
    .limit(1);

  if (record) {
    const labItems = await db
      .select({
        id: schema.labOrderItem.id,
        testName: schema.labOrderItem.testName,
        priceMinor: schema.labOrderItem.priceMinor,
      })
      .from(schema.labOrderItem)
      .innerJoin(
        schema.labOrder,
        eq(schema.labOrderItem.orderId, schema.labOrder.id),
      )
      .where(
        and(
          eq(schema.labOrder.recordId, record.id),
          eq(schema.labOrder.status, 'approved'),
        ),
      );
    for (const item of labItems) {
      if (item.priceMinor > 0) {
        charges.push({
          description: `Lab: ${item.testName}`,
          quantity: 1,
          unitPriceMinor: item.priceMinor,
          sourceType: 'lab',
          sourceId: item.id,
        });
      }
    }

    const prescriptionItems = await db
      .select({
        id: schema.prescriptionItem.id,
        medicineName: schema.prescriptionItem.medicineName,
        medicineId: schema.prescriptionItem.medicineId,
        quantity: schema.prescriptionItem.quantity,
      })
      .from(schema.prescriptionItem)
      .innerJoin(
        schema.prescription,
        eq(schema.prescriptionItem.prescriptionId, schema.prescription.id),
      )
      .where(
        and(
          eq(schema.prescription.recordId, record.id),
          eq(schema.prescription.status, 'dispensed'),
        ),
      );

    if (prescriptionItems.length > 0) {
      const allocations = await db
        .select({
          medicineId: schema.medicineBatch.medicineId,
          quantity: schema.dispensingAllocation.quantity,
          unitCostMinor: schema.medicineBatch.unitCostMinor,
        })
        .from(schema.dispensingAllocation)
        .innerJoin(
          schema.medicineBatch,
          eq(schema.dispensingAllocation.batchId, schema.medicineBatch.id),
        )
        .where(
          and(
            eq(schema.dispensingAllocation.hospitalId, hospitalId),
            exists(
              db
                .select({ id: schema.prescription.id })
                .from(schema.prescription)
                .where(
                  and(
                    eq(
                      schema.prescription.id,
                      schema.dispensingAllocation.prescriptionId,
                    ),
                    eq(schema.prescription.recordId, record.id),
                    eq(schema.prescription.status, 'dispensed'),
                  ),
                ),
            ),
          ),
        );

      const costByMedicine = new Map<string, { qty: number; cost: number }>();
      for (const alloc of allocations) {
        const entry = costByMedicine.get(alloc.medicineId) ?? {
          qty: 0,
          cost: 0,
        };
        entry.qty += alloc.quantity;
        entry.cost += alloc.quantity * alloc.unitCostMinor;
        costByMedicine.set(alloc.medicineId, entry);
      }

      for (const item of prescriptionItems) {
        const entry = costByMedicine.get(item.medicineId);
        const unitPriceMinor =
          entry && entry.qty > 0 ? Math.round(entry.cost / entry.qty) : 0;
        if (unitPriceMinor > 0) {
          charges.push({
            description: `Pharmacy: ${item.medicineName}`,
            quantity: item.quantity,
            unitPriceMinor,
            sourceType: 'pharmacy',
            sourceId: item.id,
          });
        }
      }
    }
  }

  const assignments = await db
    .select({
      id: schema.bedAssignment.id,
      admittedAt: schema.bedAssignment.admittedAt,
      dischargedAt: schema.bedAssignment.dischargedAt,
      roomName: schema.hospitalRoom.name,
      bedLabel: schema.hospitalBed.label,
      dailyRateMinor: schema.hospitalRoom.dailyRateMinor,
    })
    .from(schema.bedAssignment)
    .innerJoin(
      schema.hospitalBed,
      eq(schema.bedAssignment.bedId, schema.hospitalBed.id),
    )
    .innerJoin(
      schema.hospitalRoom,
      eq(schema.hospitalBed.roomId, schema.hospitalRoom.id),
    )
    .where(
      and(
        eq(schema.bedAssignment.patientId, appointment.patientId),
        eq(schema.bedAssignment.hospitalId, hospitalId),
      ),
    );
  for (const assignment of assignments) {
    const end = assignment.dischargedAt ?? new Date();
    const overlaps =
      assignment.admittedAt <= appointment.endsAt &&
      end >= appointment.startsAt;
    if (!overlaps || assignment.dailyRateMinor <= 0) {
      continue;
    }
    const days = Math.max(
      1,
      Math.ceil((end.getTime() - assignment.admittedAt.getTime()) / 86_400_000),
    );
    charges.push({
      description: `Room: ${assignment.roomName} bed ${assignment.bedLabel}`,
      quantity: days,
      unitPriceMinor: assignment.dailyRateMinor,
      sourceType: 'room',
      sourceId: assignment.id,
    });
  }

  return { charges };
}

export async function generateInvoiceReceiptPdf(
  actor: AuthContext,
  invoiceId: string,
): Promise<Buffer> {
  const invoice = await getInvoice(actor, invoiceId);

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
    .fontSize(18)
    .font('Helvetica-Bold')
    .text('Payment receipt', { align: 'center' });
  doc.moveDown();
  doc.font('Helvetica').fontSize(11);
  doc.text(`Invoice: ${invoice.id}`);
  doc.text(`Patient: ${invoice.patientName} (${invoice.patientMrn})`);
  doc.text(`Doctor: ${invoice.doctorName}`);
  doc.text(
    `Visit: ${new Date(invoice.appointmentStartsAt).toLocaleString('en-GB')}`,
  );
  doc.text(`Status: ${invoice.status}`);
  if (invoice.paidAt) {
    doc.text(`Paid: ${new Date(invoice.paidAt).toLocaleString('en-GB')}`);
  }
  doc.moveDown();

  for (const item of invoice.items) {
    doc.text(
      `${item.description} — ${item.quantity} × ${item.unitPriceMinor} = ${item.amountMinor}`,
    );
  }
  doc.moveDown();
  doc
    .font('Helvetica-Bold')
    .text(
      `Total: ${invoice.currency} ${(invoice.totalMinor / 100).toFixed(2)}`,
    );

  doc.end();
  return done;
}
