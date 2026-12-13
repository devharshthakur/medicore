import { randomUUID } from 'node:crypto';

import { db, schema, writeAudit } from '@medcore/db';
import type {
  CreateDepartmentInput,
  ListDepartmentsQuery,
  UpdateDepartmentInput,
} from '@medcore/shared/schemas';
import type { DepartmentDto } from '@medcore/shared/types';
import { and, asc, eq, ilike, or, type SQL } from 'drizzle-orm';

import { AppError } from '#utils/app-error.ts';
import { requirePermission } from '#utils/permissions.ts';
import {
  requireHospitalScope,
  type AuthContext,
  type RequestMeta,
} from '#utils/session.ts';

import {
  escapeLikePattern,
  getUniqueConstraintName,
  requireHospitalRecord,
} from './clinical-helpers.ts';

export async function listDepartmentsForHospital(
  actor: AuthContext,
  hospitalId: string,
  query: ListDepartmentsQuery,
): Promise<DepartmentDto[]> {
  requirePermission(actor, 'departments.list');
  requireHospitalScope(actor, hospitalId);

  const hospital = await requireHospitalRecord(db, hospitalId);

  const conditions: SQL[] = [eq(schema.department.hospitalId, hospitalId)];

  if (query.activeOnly) {
    conditions.push(eq(schema.department.isActive, true));
  }

  const search = query.search?.trim();
  if (search) {
    const pattern = `%${escapeLikePattern(search)}%`;
    const searchClause = or(
      ilike(schema.department.name, pattern),
      ilike(schema.department.code, pattern),
    );
    if (searchClause) {
      conditions.push(searchClause);
    }
  }

  const rows = await db
    .select()
    .from(schema.department)
    .where(and(...conditions))
    .orderBy(asc(schema.department.name));

  return rows.map((row) => ({
    ...row,
    hospitalName: hospital.name,
  }));
}

export async function createDepartment(
  actor: AuthContext,
  hospitalId: string,
  input: CreateDepartmentInput,
  meta: RequestMeta,
): Promise<DepartmentDto> {
  requirePermission(actor, 'departments.create');
  requireHospitalScope(actor, hospitalId);

  return db.transaction(async (tx) => {
    const hospital = await requireHospitalRecord(tx, hospitalId);
    const id = randomUUID();

    let created: typeof schema.department.$inferSelect | undefined;
    try {
      [created] = await tx
        .insert(schema.department)
        .values({
          id,
          hospitalId,
          name: input.name,
          code: input.code ?? null,
          description: input.description ?? null,
          isActive: input.isActive ?? true,
        })
        .returning();
    } catch (error) {
      if (getUniqueConstraintName(error) !== null) {
        throw new AppError({
          status: 409,
          code: 'DEPARTMENT_NAME_TAKEN',
          message:
            'A department with that name already exists in this hospital',
        });
      }
      throw error;
    }

    if (!created) {
      throw new AppError({
        status: 500,
        code: 'INTERNAL_ERROR',
        message: 'Failed to create department',
      });
    }

    await writeAudit(
      {
        actorId: actor.user.id,
        hospitalId,
        action: 'department.create',
        entityType: 'department',
        entityId: created.id,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        metadata: { name: created.name, code: created.code },
      },
      tx,
    );

    return {
      ...created,
      hospitalName: hospital.name,
    };
  });
}

export async function updateDepartment(
  actor: AuthContext,
  hospitalId: string,
  departmentId: string,
  input: UpdateDepartmentInput,
  meta: RequestMeta,
): Promise<DepartmentDto> {
  requirePermission(actor, 'departments.update');
  requireHospitalScope(actor, hospitalId);

  return db.transaction(async (tx) => {
    const hospital = await requireHospitalRecord(tx, hospitalId);

    const [existing] = await tx
      .select()
      .from(schema.department)
      .where(
        and(
          eq(schema.department.id, departmentId),
          eq(schema.department.hospitalId, hospitalId),
        ),
      )
      .limit(1)
      .for('update');

    if (!existing) {
      throw new AppError({
        status: 404,
        code: 'DEPARTMENT_NOT_FOUND',
        message: 'Department not found',
      });
    }

    const patch: Partial<typeof schema.department.$inferInsert> = {};
    if (input.name !== undefined) {
      patch.name = input.name;
    }
    if (input.code !== undefined) {
      patch.code = input.code;
    }
    if (input.description !== undefined) {
      patch.description = input.description;
    }
    if (input.isActive !== undefined) {
      patch.isActive = input.isActive;
    }

    let updated: typeof schema.department.$inferSelect | undefined;
    try {
      [updated] = await tx
        .update(schema.department)
        .set(patch)
        .where(eq(schema.department.id, existing.id))
        .returning();
    } catch (error) {
      if (getUniqueConstraintName(error) !== null) {
        throw new AppError({
          status: 409,
          code: 'DEPARTMENT_NAME_TAKEN',
          message:
            'A department with that name already exists in this hospital',
        });
      }
      throw error;
    }

    if (!updated) {
      throw new AppError({
        status: 500,
        code: 'INTERNAL_ERROR',
        message: 'Failed to update department',
      });
    }

    await writeAudit(
      {
        actorId: actor.user.id,
        hospitalId,
        action: 'department.update',
        entityType: 'department',
        entityId: updated.id,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        metadata: {
          name: updated.name,
          isActive: updated.isActive,
        },
      },
      tx,
    );

    return {
      ...updated,
      hospitalName: hospital.name,
    };
  });
}
