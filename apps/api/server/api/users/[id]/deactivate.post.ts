import { db, schema, writeAudit, type AppRole } from '@medcore/db';
import { eq } from 'drizzle-orm';
import { defineHandler } from 'nitro';
import { HTTPError, getRouterParam } from 'nitro/h3';
import { MANAGED_STAFF_ROLES, requirePermission } from '#utils/permissions.ts';
import { assertTrustedOrigin, requestMeta, requireVerified } from '#utils/session.ts';

export default defineHandler(async (event) => {
  assertTrustedOrigin(event);
  const context = await requireVerified(event);
  const id = getRouterParam(event, 'id');

  if (!id) {
    throw new HTTPError({ status: 400, message: 'User id is required' });
  }

  requirePermission(context, context.user.role === 'super-admin' ? 'users.deactivate-admin' : 'users.deactivate-staff');

  const meta = requestMeta(event);
  const target = await db.transaction(async (tx) => {
    const [row] = await tx.select().from(schema.user).where(eq(schema.user.id, id)).limit(1).for('update');

    if (!row) {
      throw new HTTPError({ status: 404, message: 'User not found' });
    }

    if (context.user.role === 'super-admin') {
      if (row.role !== 'hospital-admin') {
        throw new HTTPError({ status: 403, message: 'Super Admins deactivate Hospital Admins only' });
      }
    } else {
      if (row.hospitalId !== context.user.hospitalId) {
        throw new HTTPError({ status: 403, message: 'You can only manage staff in your own hospital' });
      }

      if (!(MANAGED_STAFF_ROLES as readonly AppRole[]).includes(row.role)) {
        throw new HTTPError({ status: 403, message: 'Only non-admin staff can be deactivated here' });
      }
    }

    if (row.banned) {
      throw new HTTPError({ status: 409, message: 'That user is already deactivated' });
    }

    const [updated] = await tx.update(schema.user).set({ banned: true, banReason: 'deactivated' }).where(eq(schema.user.id, row.id)).returning({ id: schema.user.id, banned: schema.user.banned });

    await tx.delete(schema.session).where(eq(schema.session.userId, row.id));

    await writeAudit(
      {
        actorId: context.user.id,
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

  return Response.json({ user: target });
});
