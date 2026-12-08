import { db, schema } from '@medcore/db';
import { eq } from 'drizzle-orm';
import { defineHandler } from 'nitro';
import { HTTPError, getRouterParam } from 'nitro/h3';
import { requirePermission } from '#utils/permissions.ts';
import { requireAuth, requireVerified } from '#utils/session.ts';

const PROFILE_COLUMNS = {
  id: schema.user.id,
  name: schema.user.name,
  email: schema.user.email,
  role: schema.user.role,
  hospitalId: schema.user.hospitalId,
  emailVerified: schema.user.emailVerified,
  banned: schema.user.banned,
};

export default defineHandler(async (event) => {
  const context = await requireAuth(event);
  const id = getRouterParam(event, 'id');

  if (!id) {
    throw new HTTPError({ status: 400, message: 'User id is required' });
  }

  if (context.user.id === id) {
    return Response.json({
      user: {
        id: context.user.id,
        name: context.user.name,
        email: context.user.email,
        role: context.user.role,
        hospitalId: context.user.hospitalId ?? null,
        emailVerified: context.user.emailVerified,
        banned: context.user.banned,
      },
    });
  }

  const verified = await requireVerified(event);
  requirePermission(verified, 'users.read');

  const [target] = await db.select(PROFILE_COLUMNS).from(schema.user).where(eq(schema.user.id, id)).limit(1);

  if (!target) {
    throw new HTTPError({ status: 404, message: 'User not found' });
  }

  if (verified.user.role !== 'super-admin') {
    if (verified.user.hospitalId !== target.hospitalId) {
      throw new HTTPError({ status: 403, message: 'Forbidden' });
    }
  }

  return Response.json({ user: target });
});
