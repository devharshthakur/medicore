import { db, schema, writeAudit } from '@medcore/db';
import {
  isManagedStaffRole,
  type ManagedStaffRole,
} from '@medcore/shared/constants';
import type { ListUsersQuery } from '@medcore/shared/schemas';
import type { ManagedUserDto, UserProfileDto } from '@medcore/shared/types';
import { and, desc, eq, type SQL } from 'drizzle-orm';

import { AppError } from '#utils/app-error.ts';
import { requirePermission } from '#utils/permissions.ts';
import type { AuthContext, RequestMeta } from '#utils/session.ts';

const PROFILE_COLUMNS = {
  id: schema.user.id,
  name: schema.user.name,
  email: schema.user.email,
  role: schema.user.role,
  hospitalId: schema.user.hospitalId,
  hospitalName: schema.organization.name,
  emailVerified: schema.user.emailVerified,
  banned: schema.user.banned,
};

export async function listUsersForActor(
  actor: AuthContext,
  query: ListUsersQuery,
): Promise<ManagedUserDto[]> {
  requirePermission(actor, 'users.list');

  const conditions: SQL[] = [];

  if (actor.user.role === 'super-admin') {
    if (query.hospitalId) {
      conditions.push(eq(schema.user.hospitalId, query.hospitalId));
    }
  } else {
    if (!actor.user.hospitalId) {
      throw new AppError({
        status: 403,
        code: 'FORBIDDEN',
        message: 'Forbidden',
      });
    }

    if (query.hospitalId && query.hospitalId !== actor.user.hospitalId) {
      throw new AppError({
        status: 403,
        code: 'FORBIDDEN',
        message: 'Forbidden',
      });
    }

    conditions.push(eq(schema.user.hospitalId, actor.user.hospitalId));
  }

  if (query.role) {
    conditions.push(eq(schema.user.role, query.role));
  }

  return db
    .select({
      ...PROFILE_COLUMNS,
      createdAt: schema.user.createdAt,
    })
    .from(schema.user)
    .leftJoin(
      schema.organization,
      eq(schema.user.hospitalId, schema.organization.id),
    )
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(desc(schema.user.createdAt));
}

export async function getUserProfile(
  actor: AuthContext,
  targetId: string,
): Promise<UserProfileDto> {
  if (actor.user.id === targetId) {
    let hospitalName: string | null = null;

    if (actor.user.hospitalId) {
      const [organization] = await db
        .select({ name: schema.organization.name })
        .from(schema.organization)
        .where(eq(schema.organization.id, actor.user.hospitalId))
        .limit(1);
      hospitalName = organization?.name ?? null;
    }

    return {
      id: actor.user.id,
      name: actor.user.name,
      email: actor.user.email,
      role: actor.user.role,
      hospitalId: actor.user.hospitalId ?? null,
      hospitalName,
      emailVerified: actor.user.emailVerified,
      banned: actor.user.banned,
    };
  }

  if (!actor.user.emailVerified) {
    throw new AppError({
      status: 403,
      code: 'EMAIL_NOT_VERIFIED',
      message: 'Verify your email first',
    });
  }

  requirePermission(actor, 'users.read');

  const [target] = await db
    .select(PROFILE_COLUMNS)
    .from(schema.user)
    .leftJoin(
      schema.organization,
      eq(schema.user.hospitalId, schema.organization.id),
    )
    .where(eq(schema.user.id, targetId))
    .limit(1);

  if (!target) {
    throw new AppError({
      status: 404,
      code: 'USER_NOT_FOUND',
      message: 'User not found',
    });
  }

  if (
    actor.user.role !== 'super-admin' &&
    (!actor.user.hospitalId || actor.user.hospitalId !== target.hospitalId)
  ) {
    throw new AppError({
      status: 403,
      code: 'FORBIDDEN',
      message: 'Forbidden',
    });
  }

  return target;
}

export async function updateStaffRole(
  actor: AuthContext,
  targetId: string,
  role: ManagedStaffRole,
  meta: RequestMeta,
) {
  requirePermission(actor, 'users.role-change');

  return db.transaction(async (tx) => {
    const [row] = await tx
      .select()
      .from(schema.user)
      .where(eq(schema.user.id, targetId))
      .limit(1)
      .for('update');

    if (!row) {
      throw new AppError({
        status: 404,
        code: 'USER_NOT_FOUND',
        message: 'User not found',
      });
    }

    if (!actor.user.hospitalId || row.hospitalId !== actor.user.hospitalId) {
      throw new AppError({
        status: 403,
        code: 'FORBIDDEN',
        message: 'You can only manage staff in your own hospital',
      });
    }

    if (!isManagedStaffRole(row.role)) {
      throw new AppError({
        status: 403,
        code: 'FORBIDDEN',
        message: 'Only non-admin staff roles can be changed here',
      });
    }

    if (row.role === role) {
      throw new AppError({
        status: 409,
        code: 'USER_ROLE_UNCHANGED',
        message: 'That user already has this role',
      });
    }

    const [updated] = await tx
      .update(schema.user)
      .set({ role })
      .where(eq(schema.user.id, row.id))
      .returning({ id: schema.user.id, role: schema.user.role });

    await tx.delete(schema.session).where(eq(schema.session.userId, row.id));

    await writeAudit(
      {
        actorId: actor.user.id,
        hospitalId: row.hospitalId ?? null,
        action: 'user.role-change',
        entityType: 'user',
        entityId: row.id,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        metadata: { from: row.role, to: role },
      },
      tx,
    );

    return updated;
  });
}

export async function deactivateUser(
  actor: AuthContext,
  targetId: string,
  meta: RequestMeta,
) {
  requirePermission(
    actor,
    actor.user.role === 'super-admin'
      ? 'users.deactivate-admin'
      : 'users.deactivate-staff',
  );

  return db.transaction(async (tx) => {
    const [row] = await tx
      .select()
      .from(schema.user)
      .where(eq(schema.user.id, targetId))
      .limit(1)
      .for('update');

    if (!row) {
      throw new AppError({
        status: 404,
        code: 'USER_NOT_FOUND',
        message: 'User not found',
      });
    }

    if (actor.user.role === 'super-admin') {
      if (row.role !== 'hospital-admin') {
        throw new AppError({
          status: 403,
          code: 'FORBIDDEN',
          message: 'Super Admins deactivate Hospital Admins only',
        });
      }
    } else {
      if (!actor.user.hospitalId || row.hospitalId !== actor.user.hospitalId) {
        throw new AppError({
          status: 403,
          code: 'FORBIDDEN',
          message: 'You can only manage staff in your own hospital',
        });
      }

      if (!isManagedStaffRole(row.role)) {
        throw new AppError({
          status: 403,
          code: 'FORBIDDEN',
          message: 'Only non-admin staff can be deactivated here',
        });
      }
    }

    if (row.banned) {
      throw new AppError({
        status: 409,
        code: 'USER_ALREADY_DEACTIVATED',
        message: 'That user is already deactivated',
      });
    }

    const [updated] = await tx
      .update(schema.user)
      .set({ banned: true, banReason: 'deactivated' })
      .where(eq(schema.user.id, row.id))
      .returning({ id: schema.user.id, banned: schema.user.banned });

    await tx.delete(schema.session).where(eq(schema.session.userId, row.id));

    await writeAudit(
      {
        actorId: actor.user.id,
        hospitalId: row.hospitalId ?? null,
        action: 'user.deactivate',
        entityType: 'user',
        entityId: row.id,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        metadata: { targetRole: row.role },
      },
      tx,
    );

    return updated;
  });
}
