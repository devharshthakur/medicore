import { db, schema, writeAudit, type AppRole } from '@medcore/db';
import { eq } from 'drizzle-orm';
import { defineHandler } from 'nitro';
import { HTTPError, getRouterParam } from 'nitro/h3';
import { z } from 'zod';
import { MANAGED_STAFF_ROLES, requirePermission } from '#utils/permissions.ts';
import { assertTrustedOrigin, requestMeta, requireVerified } from '#utils/session.ts';
import { readValidatedBody } from '#utils/validation.ts';

const bodySchema = z.object({
  role: z.enum(MANAGED_STAFF_ROLES),
});

export default defineHandler(async (event) => {
  assertTrustedOrigin(event);
  const context = await requireVerified(event);
  requirePermission(context, 'users.role-change');

  const id = getRouterParam(event, 'id');

  if (!id) {
    throw new HTTPError({ status: 400, message: 'User id is required' });
  }

  const body = await readValidatedBody(event, bodySchema);
  const meta = requestMeta(event);
  const target = await db.transaction(async (tx) => {
    const [row] = await tx.select().from(schema.user).where(eq(schema.user.id, id)).limit(1).for('update');

    if (!row) {
      throw new HTTPError({ status: 404, message: 'User not found' });
    }

    if (row.hospitalId !== context.user.hospitalId) {
      throw new HTTPError({ status: 403, message: 'You can only manage staff in your own hospital' });
    }

    if (!(MANAGED_STAFF_ROLES as readonly AppRole[]).includes(row.role)) {
      throw new HTTPError({ status: 403, message: 'Only non-admin staff roles can be changed here' });
    }

    if (row.role === body.role) {
      throw new HTTPError({ status: 409, message: 'That user already has this role' });
    }

    const [updated] = await tx.update(schema.user).set({ role: body.role }).where(eq(schema.user.id, row.id)).returning({ id: schema.user.id, role: schema.user.role });

    await tx.delete(schema.session).where(eq(schema.session.userId, row.id));

    await writeAudit(
      {
        actorId: context.user.id,
        hospitalId: row.hospitalId ?? null,
        action: 'user.role-change',
        entityType: 'user',
        entityId: row.id,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        metadata: { from: row.role, to: body.role },
      },
      tx,
    );

    return updated;
  });

  return Response.json({ user: target });
});
