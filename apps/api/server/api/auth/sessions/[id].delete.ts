import { ACCESS_COOKIE, REFRESH_COOKIE } from '@medcore/auth/tokens';
import { db, schema } from '@medcore/db';
import { and, eq } from 'drizzle-orm';
import { defineHandler } from 'nitro';
import { HTTPError, deleteCookie, getRouterParam } from 'nitro/h3';
import { assertTrustedOrigin, recordAudit, requireVerified } from '#utils/session.ts';

export default defineHandler(async (event) => {
  assertTrustedOrigin(event);
  const { user, session } = await requireVerified(event);
  const id = getRouterParam(event, 'id');

  if (!id) {
    throw new HTTPError({ status: 404, message: 'Session not found' });
  }

  const [deleted] = await db
    .delete(schema.session)
    .where(and(eq(schema.session.id, id), eq(schema.session.userId, user.id)))
    .returning({ id: schema.session.id });

  if (!deleted) {
    throw new HTTPError({ status: 404, message: 'Session not found' });
  }

  if (id === session.id) {
    deleteCookie(event, ACCESS_COOKIE, { path: '/' });
    deleteCookie(event, REFRESH_COOKIE, { path: '/' });
  }

  await recordAudit(event, { actorId: user.id, hospitalId: user.hospitalId, action: 'auth.logout', entityType: 'session', entityId: id });
  return { ok: true };
});
