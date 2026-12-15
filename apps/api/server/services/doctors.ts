import { randomUUID } from 'node:crypto';

import { type Database, db, schema, writeAudit } from '@medcore/db';
import type {
  CreateDoctorInput,
  DoctorAvailabilityRuleInput,
  ListDoctorCandidatesQuery,
  ListDoctorsQuery,
  ReplaceDoctorAvailabilityInput,
  UpdateDoctorInput,
} from '@medcore/shared/schemas';
import type {
  CandidateUserDto,
  DoctorAvailabilityDto,
  DoctorDepartmentSummaryDto,
  DoctorDto,
} from '@medcore/shared/types';
import {
  and,
  asc,
  desc,
  eq,
  exists,
  ilike,
  inArray,
  isNotNull,
  isNull,
  notExists,
  notInArray,
  or,
  type SQL,
} from 'drizzle-orm';

import { AppError } from '#errors/app.ts';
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
} from './clinical-helpers.ts';

type ReadExecutor = Pick<Database, 'select'>;

interface RawDoctorRow {
  doctor: typeof schema.doctor.$inferSelect;
  userName: string;
  userEmail: string;
  hospitalName: string;
}

function parseMinutes(hhmm: string): number {
  const [hours, minutes] = hhmm.split(':').map(Number);
  return (hours ?? 0) * 60 + (minutes ?? 0);
}

function assertValidAvailabilityRules(
  rules: DoctorAvailabilityRuleInput[],
  assignedDepartmentIds: Set<string>,
): void {
  const activeByDay = new Map<number, DoctorAvailabilityRuleInput[]>();

  for (const rule of rules) {
    if (!assignedDepartmentIds.has(rule.departmentId)) {
      throw new AppError({
        status: 400,
        code: 'DOCTOR_DEPARTMENT_INVALID',
        message:
          'Availability rules must reference departments assigned to this doctor',
      });
    }

    const duration = parseMinutes(rule.endTime) - parseMinutes(rule.startTime);
    if (duration < rule.slotDurationMinutes) {
      throw new AppError({
        status: 400,
        code: 'AVAILABILITY_INVALID_RANGE',
        message: 'Availability window must fit at least one full slot duration',
      });
    }

    if (rule.isActive) {
      const list = activeByDay.get(rule.dayOfWeek) ?? [];
      list.push(rule);
      activeByDay.set(rule.dayOfWeek, list);
    }
  }

  for (const dayRules of activeByDay.values()) {
    const sorted = [...dayRules].sort((a, b) =>
      a.startTime.localeCompare(b.startTime),
    );
    for (let i = 1; i < sorted.length; i += 1) {
      const previous = sorted[i - 1]!;
      const current = sorted[i]!;
      if (current.startTime < previous.endTime) {
        throw new AppError({
          status: 409,
          code: 'AVAILABILITY_OVERLAP',
          message: `Overlapping weekly schedule window on day ${current.dayOfWeek} (${previous.startTime}-${previous.endTime} and ${current.startTime}-${current.endTime})`,
        });
      }
    }
  }
}

async function hydrateDoctors(
  executor: ReadExecutor,
  rows: RawDoctorRow[],
): Promise<DoctorDto[]> {
  if (rows.length === 0) {
    return [];
  }

  const doctorIds = rows.map((row) => row.doctor.id);

  const [deptRows, availabilityRows] = await Promise.all([
    executor
      .select({
        doctorId: schema.doctorDepartment.doctorId,
        id: schema.department.id,
        name: schema.department.name,
        code: schema.department.code,
        isPrimary: schema.doctorDepartment.isPrimary,
      })
      .from(schema.doctorDepartment)
      .innerJoin(
        schema.department,
        eq(schema.doctorDepartment.departmentId, schema.department.id),
      )
      .where(inArray(schema.doctorDepartment.doctorId, doctorIds))
      .orderBy(
        desc(schema.doctorDepartment.isPrimary),
        asc(schema.department.name),
      ),
    executor
      .select({
        id: schema.doctorAvailability.id,
        doctorId: schema.doctorAvailability.doctorId,
        departmentId: schema.doctorAvailability.departmentId,
        departmentName: schema.department.name,
        dayOfWeek: schema.doctorAvailability.dayOfWeek,
        startTime: schema.doctorAvailability.startTime,
        endTime: schema.doctorAvailability.endTime,
        slotDurationMinutes: schema.doctorAvailability.slotDurationMinutes,
        isActive: schema.doctorAvailability.isActive,
      })
      .from(schema.doctorAvailability)
      .innerJoin(
        schema.department,
        eq(schema.doctorAvailability.departmentId, schema.department.id),
      )
      .where(inArray(schema.doctorAvailability.doctorId, doctorIds))
      .orderBy(
        asc(schema.doctorAvailability.dayOfWeek),
        asc(schema.doctorAvailability.startTime),
      ),
  ]);

  const departmentsByDoctor = new Map<string, DoctorDepartmentSummaryDto[]>();
  for (const dept of deptRows) {
    const list = departmentsByDoctor.get(dept.doctorId) ?? [];
    list.push({
      id: dept.id,
      name: dept.name,
      code: dept.code,
      isPrimary: dept.isPrimary,
    });
    departmentsByDoctor.set(dept.doctorId, list);
  }

  const availabilityByDoctor = new Map<string, DoctorAvailabilityDto[]>();
  for (const rule of availabilityRows) {
    const list = availabilityByDoctor.get(rule.doctorId) ?? [];
    list.push(rule);
    availabilityByDoctor.set(rule.doctorId, list);
  }

  return rows.map((row) => ({
    id: row.doctor.id,
    userId: row.doctor.userId,
    hospitalId: row.doctor.hospitalId,
    hospitalName: row.hospitalName,
    name: row.userName,
    email: row.userEmail,
    specialisation: row.doctor.specialisation,
    licenseNumber: row.doctor.licenseNumber,
    qualification: row.doctor.qualification,
    experienceYears: row.doctor.experienceYears,
    consultationFeeCents: row.doctor.consultationFeeCents,
    phone: row.doctor.phone,
    bio: row.doctor.bio,
    hasSignature: row.doctor.signatureObjectKey !== null,
    departments: departmentsByDoctor.get(row.doctor.id) ?? [],
    availability: availabilityByDoctor.get(row.doctor.id) ?? [],
    createdAt: row.doctor.createdAt,
    updatedAt: row.doctor.updatedAt,
  }));
}

async function fetchDoctorDtoById(
  executor: ReadExecutor,
  doctorId: string,
  scopedHospitalId?: string,
): Promise<DoctorDto | null> {
  const conditions: SQL[] = [
    eq(schema.doctor.id, doctorId),
    isNull(schema.doctor.deletedAt),
  ];

  if (scopedHospitalId) {
    conditions.push(eq(schema.doctor.hospitalId, scopedHospitalId));
  }

  const rows = await executor
    .select({
      doctor: schema.doctor,
      userName: schema.user.name,
      userEmail: schema.user.email,
      hospitalName: schema.organization.name,
    })
    .from(schema.doctor)
    .innerJoin(schema.user, eq(schema.doctor.userId, schema.user.id))
    .innerJoin(
      schema.organization,
      eq(schema.doctor.hospitalId, schema.organization.id),
    )
    .where(and(...conditions))
    .limit(1);

  if (rows.length === 0) {
    return null;
  }

  const [hydrated] = await hydrateDoctors(executor, rows);
  return hydrated ?? null;
}

export async function listDoctorCandidates(
  actor: AuthContext,
  query: ListDoctorCandidatesQuery,
): Promise<CandidateUserDto[]> {
  requirePermission(actor, 'doctors.candidates');
  const scopedHospitalId = resolveScopedHospitalId(actor, query.hospitalId);

  const conditions: SQL[] = [
    eq(schema.user.role, 'doctor'),
    isNotNull(schema.user.hospitalId),
    notExists(
      db
        .select({ id: schema.doctor.id })
        .from(schema.doctor)
        .where(eq(schema.doctor.userId, schema.user.id)),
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

export async function listDoctorsForActor(
  actor: AuthContext,
  query: ListDoctorsQuery,
): Promise<DoctorDto[]> {
  requirePermission(actor, 'doctors.list');
  const scopedHospitalId = resolveScopedHospitalId(actor, query.hospitalId);

  const conditions: SQL[] = [isNull(schema.doctor.deletedAt)];

  if (scopedHospitalId) {
    conditions.push(eq(schema.doctor.hospitalId, scopedHospitalId));
  }

  const specialisation = query.specialisation?.trim();
  if (specialisation) {
    conditions.push(
      ilike(
        schema.doctor.specialisation,
        `%${escapeLikePattern(specialisation)}%`,
      ),
    );
  }

  if (query.departmentId) {
    conditions.push(
      exists(
        db
          .select({ doctorId: schema.doctorDepartment.doctorId })
          .from(schema.doctorDepartment)
          .where(
            and(
              eq(schema.doctorDepartment.doctorId, schema.doctor.id),
              eq(schema.doctorDepartment.departmentId, query.departmentId),
            ),
          ),
      ),
    );
  }

  const search = query.search?.trim();
  if (search) {
    const pattern = `%${escapeLikePattern(search)}%`;
    const searchClause = or(
      ilike(schema.user.name, pattern),
      ilike(schema.user.email, pattern),
      ilike(schema.doctor.specialisation, pattern),
      ilike(schema.doctor.licenseNumber, pattern),
    );
    if (searchClause) {
      conditions.push(searchClause);
    }
  }

  const rows = await db
    .select({
      doctor: schema.doctor,
      userName: schema.user.name,
      userEmail: schema.user.email,
      hospitalName: schema.organization.name,
    })
    .from(schema.doctor)
    .innerJoin(schema.user, eq(schema.doctor.userId, schema.user.id))
    .innerJoin(
      schema.organization,
      eq(schema.doctor.hospitalId, schema.organization.id),
    )
    .where(and(...conditions))
    .orderBy(asc(schema.user.name));

  return hydrateDoctors(db, rows);
}

export async function getDoctorForActor(
  actor: AuthContext,
  doctorId: string,
): Promise<DoctorDto> {
  requirePermission(actor, 'doctors.read');
  const scopedHospitalId = resolveScopedHospitalId(actor);
  const doctor = await fetchDoctorDtoById(db, doctorId, scopedHospitalId);

  if (!doctor) {
    throw new AppError({
      status: 404,
      code: 'DOCTOR_NOT_FOUND',
      message: 'Doctor not found',
    });
  }

  return doctor;
}

export async function createDoctor(
  actor: AuthContext,
  input: CreateDoctorInput,
  meta: RequestMeta,
): Promise<DoctorDto> {
  requirePermission(actor, 'doctors.create');

  return db.transaction(async (tx) => {
    const [targetUser] = await tx
      .select()
      .from(schema.user)
      .where(eq(schema.user.id, input.userId))
      .limit(1)
      .for('update');

    if (
      !targetUser ||
      targetUser.role !== 'doctor' ||
      targetUser.banned ||
      !targetUser.hospitalId
    ) {
      throw new AppError({
        status: 400,
        code: 'DOCTOR_USER_INVALID',
        message:
          'Selected user must be an active doctor assigned to a hospital',
      });
    }

    requireHospitalScope(actor, targetUser.hospitalId);

    const [existingProfile] = await tx
      .select({ id: schema.doctor.id })
      .from(schema.doctor)
      .where(eq(schema.doctor.userId, targetUser.id))
      .limit(1);

    if (existingProfile) {
      throw new AppError({
        status: 409,
        code: 'DOCTOR_ALREADY_EXISTS',
        message: 'A doctor profile already exists for this user',
      });
    }

    const validDepartments = await tx
      .select({ id: schema.department.id })
      .from(schema.department)
      .where(
        and(
          eq(schema.department.hospitalId, targetUser.hospitalId),
          eq(schema.department.isActive, true),
          inArray(schema.department.id, input.departmentIds),
        ),
      );

    if (validDepartments.length !== input.departmentIds.length) {
      throw new AppError({
        status: 400,
        code: 'DOCTOR_DEPARTMENT_INVALID',
        message:
          'All assigned departments must be active departments in the doctor hospital',
      });
    }

    const doctorId = randomUUID();
    try {
      await tx.insert(schema.doctor).values({
        id: doctorId,
        userId: targetUser.id,
        hospitalId: targetUser.hospitalId,
        specialisation: input.specialisation,
        licenseNumber: input.licenseNumber,
        qualification: input.qualification ?? null,
        experienceYears: input.experienceYears ?? null,
        consultationFeeCents: input.consultationFeeCents,
        phone: input.phone ?? null,
        bio: input.bio ?? null,
      });
    } catch (error) {
      const constraint = getUniqueConstraintName(error);
      if (constraint !== null) {
        if (constraint.includes('license')) {
          throw new AppError({
            status: 409,
            code: 'DOCTOR_LICENSE_TAKEN',
            message: 'That license number is already assigned in this hospital',
          });
        }
        throw new AppError({
          status: 409,
          code: 'DOCTOR_ALREADY_EXISTS',
          message: 'A doctor profile already exists for this user',
        });
      }
      throw error;
    }

    const primaryDepartmentId =
      input.primaryDepartmentId ?? input.departmentIds[0]!;

    await tx.insert(schema.doctorDepartment).values(
      input.departmentIds.map((departmentId) => ({
        doctorId,
        departmentId,
        hospitalId: targetUser.hospitalId!,
        isPrimary: departmentId === primaryDepartmentId,
      })),
    );

    await writeAudit(
      {
        actorId: actor.user.id,
        hospitalId: targetUser.hospitalId,
        action: 'doctor.create',
        entityType: 'doctor',
        entityId: doctorId,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        metadata: {
          userId: targetUser.id,
          specialisation: input.specialisation,
          departmentIds: input.departmentIds,
        },
      },
      tx,
    );

    const created = await fetchDoctorDtoById(tx, doctorId);
    if (!created) {
      throw new AppError({
        status: 500,
        code: 'INTERNAL_ERROR',
        message: 'Failed to load created doctor profile',
      });
    }

    return created;
  });
}

export async function updateDoctor(
  actor: AuthContext,
  doctorId: string,
  input: UpdateDoctorInput,
  meta: RequestMeta,
): Promise<DoctorDto> {
  requirePermission(actor, 'doctors.update');
  const scopedHospitalId = resolveScopedHospitalId(actor);

  return db.transaction(async (tx) => {
    const conditions: SQL[] = [
      eq(schema.doctor.id, doctorId),
      isNull(schema.doctor.deletedAt),
    ];
    if (scopedHospitalId) {
      conditions.push(eq(schema.doctor.hospitalId, scopedHospitalId));
    }

    const [existing] = await tx
      .select()
      .from(schema.doctor)
      .where(and(...conditions))
      .limit(1)
      .for('update');

    if (!existing) {
      throw new AppError({
        status: 404,
        code: 'DOCTOR_NOT_FOUND',
        message: 'Doctor not found',
      });
    }

    const patch: Partial<typeof schema.doctor.$inferInsert> = {};
    if (input.specialisation !== undefined) {
      patch.specialisation = input.specialisation;
    }
    if (input.licenseNumber !== undefined) {
      patch.licenseNumber = input.licenseNumber;
    }
    if (input.qualification !== undefined) {
      patch.qualification = input.qualification;
    }
    if (input.experienceYears !== undefined) {
      patch.experienceYears = input.experienceYears;
    }
    if (input.consultationFeeCents !== undefined) {
      patch.consultationFeeCents = input.consultationFeeCents;
    }
    if (input.phone !== undefined) {
      patch.phone = input.phone;
    }
    if (input.bio !== undefined) {
      patch.bio = input.bio;
    }

    if (Object.keys(patch).length > 0) {
      try {
        await tx
          .update(schema.doctor)
          .set(patch)
          .where(eq(schema.doctor.id, existing.id));
      } catch (error) {
        if (getUniqueConstraintName(error) !== null) {
          throw new AppError({
            status: 409,
            code: 'DOCTOR_LICENSE_TAKEN',
            message: 'That license number is already assigned in this hospital',
          });
        }
        throw error;
      }
    }

    if (input.departmentIds !== undefined) {
      const validDepartments = await tx
        .select({ id: schema.department.id })
        .from(schema.department)
        .where(
          and(
            eq(schema.department.hospitalId, existing.hospitalId),
            eq(schema.department.isActive, true),
            inArray(schema.department.id, input.departmentIds),
          ),
        );

      if (validDepartments.length !== input.departmentIds.length) {
        throw new AppError({
          status: 400,
          code: 'DOCTOR_DEPARTMENT_INVALID',
          message:
            'All assigned departments must be active departments in the doctor hospital',
        });
      }

      const primaryDepartmentId =
        input.primaryDepartmentId ?? input.departmentIds[0]!;

      await tx
        .delete(schema.doctorDepartment)
        .where(eq(schema.doctorDepartment.doctorId, existing.id));

      await tx.insert(schema.doctorDepartment).values(
        input.departmentIds.map((departmentId) => ({
          doctorId: existing.id,
          departmentId,
          hospitalId: existing.hospitalId,
          isPrimary: departmentId === primaryDepartmentId,
        })),
      );

      await tx
        .delete(schema.doctorAvailability)
        .where(
          and(
            eq(schema.doctorAvailability.doctorId, existing.id),
            notInArray(
              schema.doctorAvailability.departmentId,
              input.departmentIds,
            ),
          ),
        );
    } else if (input.primaryDepartmentId) {
      const existingLinks = await tx
        .select({ departmentId: schema.doctorDepartment.departmentId })
        .from(schema.doctorDepartment)
        .where(eq(schema.doctorDepartment.doctorId, existing.id));

      if (
        !existingLinks.some(
          (link) => link.departmentId === input.primaryDepartmentId,
        )
      ) {
        throw new AppError({
          status: 400,
          code: 'DOCTOR_DEPARTMENT_INVALID',
          message: 'Primary department must be assigned to this doctor',
        });
      }

      await tx
        .update(schema.doctorDepartment)
        .set({ isPrimary: false })
        .where(eq(schema.doctorDepartment.doctorId, existing.id));

      await tx
        .update(schema.doctorDepartment)
        .set({ isPrimary: true })
        .where(
          and(
            eq(schema.doctorDepartment.doctorId, existing.id),
            eq(schema.doctorDepartment.departmentId, input.primaryDepartmentId),
          ),
        );
    }

    await writeAudit(
      {
        actorId: actor.user.id,
        hospitalId: existing.hospitalId,
        action: 'doctor.update',
        entityType: 'doctor',
        entityId: existing.id,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        metadata: {
          updatedFields: Object.keys(input),
        },
      },
      tx,
    );

    const updated = await fetchDoctorDtoById(tx, existing.id);
    if (!updated) {
      throw new AppError({
        status: 500,
        code: 'INTERNAL_ERROR',
        message: 'Failed to load updated doctor profile',
      });
    }

    return updated;
  });
}

export async function softDeleteDoctor(
  actor: AuthContext,
  doctorId: string,
  meta: RequestMeta,
): Promise<void> {
  requirePermission(actor, 'doctors.delete');
  const scopedHospitalId = resolveScopedHospitalId(actor);

  await db.transaction(async (tx) => {
    const conditions: SQL[] = [
      eq(schema.doctor.id, doctorId),
      isNull(schema.doctor.deletedAt),
    ];
    if (scopedHospitalId) {
      conditions.push(eq(schema.doctor.hospitalId, scopedHospitalId));
    }

    const [existing] = await tx
      .select({
        id: schema.doctor.id,
        hospitalId: schema.doctor.hospitalId,
        userId: schema.doctor.userId,
      })
      .from(schema.doctor)
      .where(and(...conditions))
      .limit(1)
      .for('update');

    if (!existing) {
      throw new AppError({
        status: 404,
        code: 'DOCTOR_NOT_FOUND',
        message: 'Doctor not found',
      });
    }

    await assertNoUpcomingAppointments(tx, 'doctor', existing.id);

    await tx
      .update(schema.doctor)
      .set({ deletedAt: new Date() })
      .where(eq(schema.doctor.id, existing.id));

    await writeAudit(
      {
        actorId: actor.user.id,
        hospitalId: existing.hospitalId,
        action: 'doctor.delete',
        entityType: 'doctor',
        entityId: existing.id,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        metadata: { userId: existing.userId, softDelete: true },
      },
      tx,
    );
  });
}

export async function getDoctorAvailability(
  actor: AuthContext,
  doctorId: string,
): Promise<DoctorAvailabilityDto[]> {
  requirePermission(actor, 'doctors.availability.read');
  const doctor = await getDoctorForActor(actor, doctorId);
  return doctor.availability;
}

export async function replaceDoctorAvailability(
  actor: AuthContext,
  doctorId: string,
  input: ReplaceDoctorAvailabilityInput,
  meta: RequestMeta,
): Promise<DoctorAvailabilityDto[]> {
  requirePermission(actor, 'doctors.availability.write');
  const scopedHospitalId = resolveScopedHospitalId(actor);

  return db.transaction(async (tx) => {
    const conditions: SQL[] = [
      eq(schema.doctor.id, doctorId),
      isNull(schema.doctor.deletedAt),
    ];
    if (scopedHospitalId) {
      conditions.push(eq(schema.doctor.hospitalId, scopedHospitalId));
    }

    const [existing] = await tx
      .select()
      .from(schema.doctor)
      .where(and(...conditions))
      .limit(1)
      .for('update');

    if (!existing) {
      throw new AppError({
        status: 404,
        code: 'DOCTOR_NOT_FOUND',
        message: 'Doctor not found',
      });
    }

    if (actor.user.role === 'doctor' && existing.userId !== actor.user.id) {
      throw new AppError({
        status: 403,
        code: 'FORBIDDEN',
        message: 'Doctors can only manage their own availability schedule',
      });
    }

    const assignedLinks = await tx
      .select({ departmentId: schema.doctorDepartment.departmentId })
      .from(schema.doctorDepartment)
      .where(eq(schema.doctorDepartment.doctorId, existing.id));

    const assignedDepartmentIds = new Set(
      assignedLinks.map((link) => link.departmentId),
    );

    assertValidAvailabilityRules(input.rules, assignedDepartmentIds);

    await tx
      .delete(schema.doctorAvailability)
      .where(eq(schema.doctorAvailability.doctorId, existing.id));

    if (input.rules.length > 0) {
      await tx.insert(schema.doctorAvailability).values(
        input.rules.map((rule) => ({
          id: randomUUID(),
          hospitalId: existing.hospitalId,
          doctorId: existing.id,
          departmentId: rule.departmentId,
          dayOfWeek: rule.dayOfWeek,
          startTime: rule.startTime,
          endTime: rule.endTime,
          slotDurationMinutes: rule.slotDurationMinutes,
          isActive: rule.isActive,
        })),
      );
    }

    await writeAudit(
      {
        actorId: actor.user.id,
        hospitalId: existing.hospitalId,
        action: 'doctor.availability.replace',
        entityType: 'doctor',
        entityId: existing.id,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        metadata: { ruleCount: input.rules.length },
      },
      tx,
    );

    return tx
      .select({
        id: schema.doctorAvailability.id,
        doctorId: schema.doctorAvailability.doctorId,
        departmentId: schema.doctorAvailability.departmentId,
        departmentName: schema.department.name,
        dayOfWeek: schema.doctorAvailability.dayOfWeek,
        startTime: schema.doctorAvailability.startTime,
        endTime: schema.doctorAvailability.endTime,
        slotDurationMinutes: schema.doctorAvailability.slotDurationMinutes,
        isActive: schema.doctorAvailability.isActive,
      })
      .from(schema.doctorAvailability)
      .innerJoin(
        schema.department,
        eq(schema.doctorAvailability.departmentId, schema.department.id),
      )
      .where(eq(schema.doctorAvailability.doctorId, existing.id))
      .orderBy(
        asc(schema.doctorAvailability.dayOfWeek),
        asc(schema.doctorAvailability.startTime),
      );
  });
}
