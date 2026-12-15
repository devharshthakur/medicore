import { randomUUID } from 'node:crypto';

import { db, schema, writeAudit } from '@medcore/db';
import type {
  CreateInsuranceClaimInput,
  DecideInsuranceClaimInput,
  ListInsuranceClaimsQuery,
} from '@medcore/shared/schemas';
import type { InsuranceClaimDto } from '@medcore/shared/types';
import { and, desc, eq, type SQL } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';

import { AppError } from '#errors/app.ts';
import { requirePermission } from '#utils/permissions.ts';
import type { AuthContext, RequestMeta } from '#utils/session.ts';

const patientUser = alias(schema.user, 'claim_patient_user');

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

async function loadClaimDto(claimId: string): Promise<InsuranceClaimDto> {
  const [row] = await db
    .select({
      id: schema.insuranceClaim.id,
      hospitalId: schema.insuranceClaim.hospitalId,
      invoiceId: schema.insuranceClaim.invoiceId,
      invoiceTotalMinor: schema.invoice.totalMinor,
      patientId: schema.invoice.patientId,
      patientName: patientUser.name,
      insurerName: schema.insuranceClaim.insurerName,
      policyNumber: schema.insuranceClaim.policyNumber,
      claimReference: schema.insuranceClaim.claimReference,
      claimedAmountMinor: schema.insuranceClaim.claimedAmountMinor,
      approvedAmountMinor: schema.insuranceClaim.approvedAmountMinor,
      status: schema.insuranceClaim.status,
      notes: schema.insuranceClaim.notes,
      decidedAt: schema.insuranceClaim.decidedAt,
      createdAt: schema.insuranceClaim.createdAt,
    })
    .from(schema.insuranceClaim)
    .innerJoin(
      schema.invoice,
      eq(schema.insuranceClaim.invoiceId, schema.invoice.id),
    )
    .innerJoin(schema.patient, eq(schema.invoice.patientId, schema.patient.id))
    .innerJoin(patientUser, eq(schema.patient.userId, patientUser.id))
    .where(eq(schema.insuranceClaim.id, claimId))
    .limit(1);

  if (!row) {
    notFound('Insurance claim not found');
  }
  return row!;
}

export async function createInsuranceClaim(
  actor: AuthContext,
  invoiceId: string,
  input: CreateInsuranceClaimInput,
  meta: RequestMeta,
): Promise<InsuranceClaimDto> {
  requirePermission(actor, 'claims.create');
  const hospitalId = requireHospitalId(actor);

  const createdClaimId = await db.transaction(async (tx) => {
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
      .for('share');
    if (!invoice) {
      notFound('Invoice not found');
    }
    if (invoice!.status === 'draft') {
      conflict('Insurance claims can only be filed for finalized invoices');
    }
    if (input.claimedAmountMinor > invoice!.totalMinor) {
      throw new AppError({
        status: 400,
        code: 'BAD_REQUEST',
        message: 'Claimed amount cannot exceed the invoice total',
      });
    }

    const claimId = randomUUID();
    await tx.insert(schema.insuranceClaim).values({
      id: claimId,
      hospitalId,
      invoiceId: invoice!.id,
      insurerName: input.insurerName,
      policyNumber: input.policyNumber,
      claimReference: input.claimReference ?? null,
      claimedAmountMinor: input.claimedAmountMinor,
      notes: input.notes ?? null,
      submittedById: actor.user.id,
    });

    await writeAudit(
      {
        actorId: actor.user.id,
        hospitalId,
        action: 'insurance_claim.create',
        entityType: 'insurance_claim',
        entityId: claimId,
        ...meta,
        metadata: {
          invoiceId: invoice!.id,
          claimedAmountMinor: input.claimedAmountMinor,
        },
      },
      tx,
    );

    return claimId;
  });
  return loadClaimDto(createdClaimId);
}

export async function listInsuranceClaims(
  actor: AuthContext,
  query: ListInsuranceClaimsQuery,
): Promise<{ claims: InsuranceClaimDto[] }> {
  requirePermission(actor, 'claims.list');
  const hospitalId = requireHospitalId(actor);

  const conditions: SQL[] = [eq(schema.insuranceClaim.hospitalId, hospitalId)];
  if (query.status) {
    conditions.push(eq(schema.insuranceClaim.status, query.status));
  }
  if (query.invoiceId) {
    conditions.push(eq(schema.insuranceClaim.invoiceId, query.invoiceId));
  }

  const rows = await db
    .select({ id: schema.insuranceClaim.id })
    .from(schema.insuranceClaim)
    .where(and(...conditions))
    .orderBy(desc(schema.insuranceClaim.createdAt));

  const claims: InsuranceClaimDto[] = [];
  for (const row of rows) {
    claims.push(await loadClaimDto(row.id));
  }
  return { claims };
}

export async function decideInsuranceClaim(
  actor: AuthContext,
  claimId: string,
  input: DecideInsuranceClaimInput,
  meta: RequestMeta,
): Promise<InsuranceClaimDto> {
  requirePermission(actor, 'claims.decide');
  const hospitalId = requireHospitalId(actor);

  if (
    input.status === 'approved' &&
    (input.approvedAmountMinor === null ||
      input.approvedAmountMinor === undefined)
  ) {
    throw new AppError({
      status: 400,
      code: 'BAD_REQUEST',
      message: 'Approved amount is required when approving a claim',
    });
  }

  await db.transaction(async (tx) => {
    const [row] = await tx
      .select()
      .from(schema.insuranceClaim)
      .where(
        and(
          eq(schema.insuranceClaim.id, claimId),
          eq(schema.insuranceClaim.hospitalId, hospitalId),
        ),
      )
      .limit(1)
      .for('update');
    if (!row) {
      notFound('Insurance claim not found');
    }
    if (row!.status !== 'submitted') {
      conflict('This claim has already been decided');
    }
    if (
      input.approvedAmountMinor !== null &&
      input.approvedAmountMinor !== undefined &&
      input.approvedAmountMinor > row!.claimedAmountMinor
    ) {
      throw new AppError({
        status: 400,
        code: 'BAD_REQUEST',
        message: 'Approved amount cannot exceed the claimed amount',
      });
    }

    await tx
      .update(schema.insuranceClaim)
      .set({
        status: input.status,
        approvedAmountMinor:
          input.status === 'approved'
            ? (input.approvedAmountMinor ?? null)
            : null,
        decidedById: actor.user.id,
        decidedAt: new Date(),
      })
      .where(eq(schema.insuranceClaim.id, row!.id));

    await writeAudit(
      {
        actorId: actor.user.id,
        hospitalId,
        action: 'insurance_claim.decide',
        entityType: 'insurance_claim',
        entityId: row!.id,
        ...meta,
        metadata: {
          status: input.status,
          approvedAmountMinor: input.approvedAmountMinor ?? null,
        },
      },
      tx,
    );
  });
  return loadClaimDto(claimId);
}
