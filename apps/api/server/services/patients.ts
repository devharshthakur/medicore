import { randomUUID } from 'node:crypto';

import { type Database, db, schema, writeAudit } from '@medcore/db';
import type {
  CreatePatientInput,
  ListPatientCandidatesQuery,
  ListPatientsQuery,
  UpdatePatientInput,
  UpsertOwnPatientProfileInput,
} from '@medcore/shared/schemas';
import type { CandidateUserDto, PatientDto } from '@medcore/shared/types';
import {
  and,
  asc,
  eq,
  ilike,
  isNotNull,
  isNull,
  notExists,
  or,
  type SQL,
} from 'drizzle-orm';

import { AppError } from '#utils/app-error.ts';
import { requirePermission } from '#utils/permissions.ts';
import {
  requireHospitalScope,
  type AuthContext,
  type RequestMeta,
} from '#utils/session.ts';

import {
  assertNoUpcomingAppointments,
  escapeLikePattern,
  getUniqueConstraintName,
  resolveScopedHospitalId,
  toAddressDto,
  upsertHospitalAddress,
} from './clinical-helpers.ts';

type ReadExecutor = Pick<Database, 'select'>;

function generateMrn(): string {
  return `MRN-${randomUUID().replace(/-/g, '').slice(0, 8).toUpperCase()}`;
}

interface RawPatientRow {
  patient: typeof schema.patient.$inferSelect;
  userName: string;
  userEmail: string;
  hospitalName: string;
  address: typeof schema.address.$inferSelect | null;
}

function mapPatientRow(row: RawPatientRow): PatientDto {
  return {
    id: row.patient.id,
    userId: row.patient.userId,
    hospitalId: row.patient.hospitalId,
    hospitalName: row.hospitalName,
    name: row.userName,
    email: row.userEmail,
    mrn: row.patient.mrn,
    dateOfBirth: row.patient.dateOfBirth,
    gender: row.patient.gender,
    bloodGroup: row.patient.bloodGroup,
    phone: row.patient.phone,
    emergencyContactName: row.patient.emergencyContactName,
    emergencyContactPhone: row.patient.emergencyContactPhone,
    emergencyContactRelation: row.patient.emergencyContactRelation,
    address: toAddressDto(row.address),
    createdAt: row.patient.createdAt,
    updatedAt: row.patient.updatedAt,
  };
}

async function fetchPatientDto(
  executor: ReadExecutor,
  conditions: SQL[],
): Promise<PatientDto | null> {
  const [row] = await executor
    .select({
      patient: schema.patient,
      userName: schema.user.name,
      userEmail: schema.user.email,
      hospitalName: schema.organization.name,
      address: schema.address,
    })
    .from(schema.patient)
    .innerJoin(schema.user, eq(schema.patient.userId, schema.user.id))
    .innerJoin(
      schema.organization,
      eq(schema.patient.hospitalId, schema.organization.id),
    )
    .leftJoin(schema.address, eq(schema.patient.addressId, schema.address.id))
    .where(and(...conditions))
    .limit(1);

  return row ? mapPatientRow(row) : null;
}

export async function listPatientCandidates(
  actor: AuthContext,
  query: ListPatientCandidatesQuery,
): Promise<CandidateUserDto[]> {
  requirePermission(actor, 'patients.candidates');
  const scopedHospitalId = resolveScopedHospitalId(actor, query.hospitalId);

  const conditions: SQL[] = [
    eq(schema.user.role, 'patient'),
    isNotNull(schema.user.hospitalId),
    notExists(
      db
        .select({ id: schema.patient.id })
        .from(schema.patient)
        .where(eq(schema.patient.userId, schema.user.id)),
    ),
  ];

  const notBanned = or(
    isNull(schema.user.banned),
    eq(schema.user.banned, false),
  );
  if (notBanned) {
    conditions.push(notBanned);
  }

  if (scopedHospitalId) {
    conditions.push(eq(schema.user.hospitalId, scopedHospitalId));
  }

  const rows = await db
    .select({
      id: schema.user.id,
      name: schema.user.name,
      email: schema.user.email,
      hospitalId: schema.user.hospitalId,
      hospitalName: schema.organization.name,
      emailVerified: schema.user.emailVerified,
    })
    .from(schema.user)
    .innerJoin(
      schema.organization,
      eq(schema.user.hospitalId, schema.organization.id),
    )
    .where(and(...conditions))
    .orderBy(asc(schema.user.name));

  return rows
    .filter((row): row is CandidateUserDto => row.hospitalId !== null)
    .map((row) => row);
}

export async function listPatientsForActor(
  actor: AuthContext,
  query: ListPatientsQuery,
): Promise<PatientDto[]> {
  requirePermission(actor, 'patients.list');
  const scopedHospitalId = resolveScopedHospitalId(actor, query.hospitalId);

  const conditions: SQL[] = [isNull(schema.patient.deletedAt)];

  if (scopedHospitalId) {
    conditions.push(eq(schema.patient.hospitalId, scopedHospitalId));
  }

  const search = query.search?.trim();
  if (search) {
    const pattern = `%${escapeLikePattern(search)}%`;
    const searchClause = or(
      ilike(schema.user.name, pattern),
      ilike(schema.user.email, pattern),
      ilike(schema.patient.mrn, pattern),
      ilike(schema.patient.phone, pattern),
    );
    if (searchClause) {
      conditions.push(searchClause);
    }
  }

  const rows = await db
    .select({
      patient: schema.patient,
      userName: schema.user.name,
      userEmail: schema.user.email,
      hospitalName: schema.organization.name,
      address: schema.address,
    })
    .from(schema.patient)
    .innerJoin(schema.user, eq(schema.patient.userId, schema.user.id))
    .innerJoin(
      schema.organization,
      eq(schema.patient.hospitalId, schema.organization.id),
    )
    .leftJoin(schema.address, eq(schema.patient.addressId, schema.address.id))
    .where(and(...conditions))
    .orderBy(asc(schema.user.name));

  return rows.map(mapPatientRow);
}

export async function getPatientForActor(
  actor: AuthContext,
  patientId: string,
): Promise<PatientDto> {
  requirePermission(actor, 'patients.read');
  const scopedHospitalId = resolveScopedHospitalId(actor);

  const conditions: SQL[] = [
    eq(schema.patient.id, patientId),
    isNull(schema.patient.deletedAt),
  ];

  if (scopedHospitalId) {
    conditions.push(eq(schema.patient.hospitalId, scopedHospitalId));
  }

  const patient = await fetchPatientDto(db, conditions);

  if (!patient) {
    throw new AppError({
      status: 404,
      code: 'PATIENT_NOT_FOUND',
      message: 'Patient not found',
    });
  }

  return patient;
}

export async function getOwnPatientProfile(
  actor: AuthContext,
): Promise<PatientDto | null> {
  requirePermission(actor, 'patients.self.read');

  if (!actor.user.hospitalId) {
    throw new AppError({
      status: 403,
      code: 'FORBIDDEN',
      message: 'Forbidden',
    });
  }

  return fetchPatientDto(db, [
    eq(schema.patient.userId, actor.user.id),
    eq(schema.patient.hospitalId, actor.user.hospitalId),
    isNull(schema.patient.deletedAt),
  ]);
}

export async function upsertOwnPatientProfile(
  actor: AuthContext,
  input: UpsertOwnPatientProfileInput,
  meta: RequestMeta,
): Promise<PatientDto> {
  requirePermission(actor, 'patients.self.upsert');

  if (!actor.user.hospitalId) {
    throw new AppError({
      status: 403,
      code: 'FORBIDDEN',
      message: 'Forbidden',
    });
  }

  const hospitalId = actor.user.hospitalId;

  return db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(schema.patient)
      .where(eq(schema.patient.userId, actor.user.id))
      .limit(1)
      .for('update');

    if (existing?.deletedAt) {
      throw new AppError({
        status: 403,
        code: 'FORBIDDEN',
        message: 'Your patient record has been archived; contact reception',
      });
    }

    if (existing) {
      const addressId = await upsertHospitalAddress(
        tx,
        hospitalId,
        existing.addressId,
        input.address,
      );

      await tx
        .update(schema.patient)
        .set({
          dateOfBirth: input.dateOfBirth,
          gender: input.gender,
          bloodGroup:
            input.bloodGroup !== undefined
              ? input.bloodGroup
              : existing.bloodGroup,
          phone: input.phone !== undefined ? input.phone : existing.phone,
          emergencyContactName:
            input.emergencyContactName !== undefined
              ? input.emergencyContactName
              : existing.emergencyContactName,
          emergencyContactPhone:
            input.emergencyContactPhone !== undefined
              ? input.emergencyContactPhone
              : existing.emergencyContactPhone,
          emergencyContactRelation:
            input.emergencyContactRelation !== undefined
              ? input.emergencyContactRelation
              : existing.emergencyContactRelation,
          addressId,
        })
        .where(eq(schema.patient.id, existing.id));

      await writeAudit(
        {
          actorId: actor.user.id,
          hospitalId,
          action: 'patient.self-update',
          entityType: 'patient',
          entityId: existing.id,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
        },
        tx,
      );

      const updated = await fetchPatientDto(tx, [
        eq(schema.patient.id, existing.id),
      ]);
      if (!updated) {
        throw new AppError({
          status: 500,
          code: 'INTERNAL_ERROR',
          message: 'Failed to load updated patient profile',
        });
      }
      return updated;
    }

    const patientId = randomUUID();
    const addressId = await upsertHospitalAddress(
      tx,
      hospitalId,
      null,
      input.address,
    );

    await tx.insert(schema.patient).values({
      id: patientId,
      userId: actor.user.id,
      hospitalId,
      mrn: generateMrn(),
      dateOfBirth: input.dateOfBirth,
      gender: input.gender,
      bloodGroup: input.bloodGroup ?? null,
      phone: input.phone ?? null,
      emergencyContactName: input.emergencyContactName ?? null,
      emergencyContactPhone: input.emergencyContactPhone ?? null,
      emergencyContactRelation: input.emergencyContactRelation ?? null,
      addressId,
    });

    await writeAudit(
      {
        actorId: actor.user.id,
        hospitalId,
        action: 'patient.self-create',
        entityType: 'patient',
        entityId: patientId,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      },
      tx,
    );

    const created = await fetchPatientDto(tx, [
      eq(schema.patient.id, patientId),
    ]);
    if (!created) {
      throw new AppError({
        status: 500,
        code: 'INTERNAL_ERROR',
        message: 'Failed to load created patient profile',
      });
    }
    return created;
  });
}

export async function createPatient(
  actor: AuthContext,
  input: CreatePatientInput,
  meta: RequestMeta,
): Promise<PatientDto> {
  requirePermission(actor, 'patients.create');

  return db.transaction(async (tx) => {
    const [targetUser] = await tx
      .select()
      .from(schema.user)
      .where(eq(schema.user.id, input.userId))
      .limit(1)
      .for('update');

    if (
      !targetUser ||
      targetUser.role !== 'patient' ||
      targetUser.banned ||
      !targetUser.hospitalId
    ) {
      throw new AppError({
        status: 400,
        code: 'PATIENT_USER_INVALID',
        message:
          'Selected user must be an active patient assigned to a hospital',
      });
    }

    requireHospitalScope(actor, targetUser.hospitalId);

    const [existingProfile] = await tx
      .select({ id: schema.patient.id })
      .from(schema.patient)
      .where(eq(schema.patient.userId, targetUser.id))
      .limit(1);

    if (existingProfile) {
      throw new AppError({
        status: 409,
        code: 'PATIENT_ALREADY_EXISTS',
        message: 'A patient profile already exists for this user',
      });
    }

    const patientId = randomUUID();
    const mrn = input.mrn ?? generateMrn();
    const addressId = await upsertHospitalAddress(
      tx,
      targetUser.hospitalId,
      null,
      input.address,
    );

    try {
      await tx.insert(schema.patient).values({
        id: patientId,
        userId: targetUser.id,
        hospitalId: targetUser.hospitalId,
        mrn,
        dateOfBirth: input.dateOfBirth,
        gender: input.gender,
        bloodGroup: input.bloodGroup ?? null,
        phone: input.phone ?? null,
        emergencyContactName: input.emergencyContactName ?? null,
        emergencyContactPhone: input.emergencyContactPhone ?? null,
        emergencyContactRelation: input.emergencyContactRelation ?? null,
        addressId,
      });
    } catch (error) {
      const constraint = getUniqueConstraintName(error);
      if (constraint !== null) {
        if (constraint.includes('mrn')) {
          throw new AppError({
            status: 409,
            code: 'PATIENT_MRN_TAKEN',
            message: 'That MRN is already assigned in this hospital',
          });
        }
        throw new AppError({
          status: 409,
          code: 'PATIENT_ALREADY_EXISTS',
          message: 'A patient profile already exists for this user',
        });
      }
      throw error;
    }

    await writeAudit(
      {
        actorId: actor.user.id,
        hospitalId: targetUser.hospitalId,
        action: 'patient.create',
        entityType: 'patient',
        entityId: patientId,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        metadata: { userId: targetUser.id, mrn },
      },
      tx,
    );

    const created = await fetchPatientDto(tx, [
      eq(schema.patient.id, patientId),
    ]);
    if (!created) {
      throw new AppError({
        status: 500,
        code: 'INTERNAL_ERROR',
        message: 'Failed to load created patient profile',
      });
    }
    return created;
  });
}

export async function updatePatient(
  actor: AuthContext,
  patientId: string,
  input: UpdatePatientInput,
  meta: RequestMeta,
): Promise<PatientDto> {
  requirePermission(actor, 'patients.update');
  const scopedHospitalId = resolveScopedHospitalId(actor);

  return db.transaction(async (tx) => {
    const conditions: SQL[] = [
      eq(schema.patient.id, patientId),
      isNull(schema.patient.deletedAt),
    ];
    if (scopedHospitalId) {
      conditions.push(eq(schema.patient.hospitalId, scopedHospitalId));
    }

    const [existing] = await tx
      .select()
      .from(schema.patient)
      .where(and(...conditions))
      .limit(1)
      .for('update');

    if (!existing) {
      throw new AppError({
        status: 404,
        code: 'PATIENT_NOT_FOUND',
        message: 'Patient not found',
      });
    }

    const addressId = await upsertHospitalAddress(
      tx,
      existing.hospitalId,
      existing.addressId,
      input.address,
    );

    const patch: Partial<typeof schema.patient.$inferInsert> = {};
    if (input.mrn !== undefined) {
      patch.mrn = input.mrn;
    }
    if (input.dateOfBirth !== undefined) {
      patch.dateOfBirth = input.dateOfBirth;
    }
    if (input.gender !== undefined) {
      patch.gender = input.gender;
    }
    if (input.bloodGroup !== undefined) {
      patch.bloodGroup = input.bloodGroup;
    }
    if (input.phone !== undefined) {
      patch.phone = input.phone;
    }
    if (input.emergencyContactName !== undefined) {
      patch.emergencyContactName = input.emergencyContactName;
    }
    if (input.emergencyContactPhone !== undefined) {
      patch.emergencyContactPhone = input.emergencyContactPhone;
    }
    if (input.emergencyContactRelation !== undefined) {
      patch.emergencyContactRelation = input.emergencyContactRelation;
    }
    if (input.address !== undefined) {
      patch.addressId = addressId;
    }

    if (Object.keys(patch).length > 0) {
      try {
        await tx
          .update(schema.patient)
          .set(patch)
          .where(eq(schema.patient.id, existing.id));
      } catch (error) {
        if (getUniqueConstraintName(error) !== null) {
          throw new AppError({
            status: 409,
            code: 'PATIENT_MRN_TAKEN',
            message: 'That MRN is already assigned in this hospital',
          });
        }
        throw error;
      }
    }

    await writeAudit(
      {
        actorId: actor.user.id,
        hospitalId: existing.hospitalId,
        action: 'patient.update',
        entityType: 'patient',
        entityId: existing.id,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        metadata: { updatedFields: Object.keys(input) },
      },
      tx,
    );

    const updated = await fetchPatientDto(tx, [
      eq(schema.patient.id, existing.id),
    ]);
    if (!updated) {
      throw new AppError({
        status: 500,
        code: 'INTERNAL_ERROR',
        message: 'Failed to load updated patient profile',
      });
    }
    return updated;
  });
}

export async function softDeletePatient(
  actor: AuthContext,
  patientId: string,
  meta: RequestMeta,
): Promise<void> {
  requirePermission(actor, 'patients.delete');
  const scopedHospitalId = resolveScopedHospitalId(actor);

  await db.transaction(async (tx) => {
    const conditions: SQL[] = [
      eq(schema.patient.id, patientId),
      isNull(schema.patient.deletedAt),
    ];
    if (scopedHospitalId) {
      conditions.push(eq(schema.patient.hospitalId, scopedHospitalId));
    }

    const [existing] = await tx
      .select({
        id: schema.patient.id,
        hospitalId: schema.patient.hospitalId,
        userId: schema.patient.userId,
      })
      .from(schema.patient)
      .where(and(...conditions))
      .limit(1)
      .for('update');

    if (!existing) {
      throw new AppError({
        status: 404,
        code: 'PATIENT_NOT_FOUND',
        message: 'Patient not found',
      });
    }

    await assertNoUpcomingAppointments(tx, 'patient', existing.id);

    await tx
      .update(schema.patient)
      .set({ deletedAt: new Date() })
      .where(eq(schema.patient.id, existing.id));

    await writeAudit(
      {
        actorId: actor.user.id,
        hospitalId: existing.hospitalId,
        action: 'patient.delete',
        entityType: 'patient',
        entityId: existing.id,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        metadata: { userId: existing.userId, softDelete: true },
      },
      tx,
    );
  });
}
