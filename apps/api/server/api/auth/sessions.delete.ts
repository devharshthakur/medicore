import { ACCESS_COOKIE, REFRESH_COOKIE } from '@medcore/auth/tokens';
import { db, schema } from '@medcore/db';
import { eq } from 'drizzle-orm';
import { defineHandler } from 'nitro';
import { deleteCookie } from 'nitro/h3';
import { assertTrustedOrigin, recordAudit, requireVerified } from '#utils/session.ts';

export default defineHandler(async (event) => {
  assertTrustedOrigin(event);
  const { user } = await requireVerified(event);

  await db.delete(schema.session).where(eq(schema.session.userId, user.id));
  deleteCookie(event, ACCESS_COOKIE, { path: '/' });
  deleteCookie(event, REFRESH_COOKIE, { path: '/' });

  await recordAudit(event, { actorId: user.id, hospitalId: user.hospitalId, action: 'auth.logout-all', entityType: 'user', entityId: user.id });
  return { ok: true };
});
