import { ACCESS_COOKIE, REFRESH_COOKIE } from '@medcore/auth/tokens';
import { db, schema } from '@medcore/db';
import { eq } from 'drizzle-orm';
import { defineHandler } from 'nitro';
import { deleteCookie } from 'nitro/h3';
import { auth } from '#utils/auth.ts';
import { assertTrustedOrigin } from '#utils/session.ts';

export default defineHandler(async (event) => {
  assertTrustedOrigin(event);

  const session = await auth.api.getSession({ headers: event.req.headers });

  if (session) {
    await db.update(schema.refreshFamily).set({ revokedAt: new Date(), revokeReason: 'logout' }).where(eq(schema.refreshFamily.sessionId, session.session.id));
    await auth.api.signOut({ headers: event.req.headers });
  }

  deleteCookie(event, ACCESS_COOKIE, { path: '/' });
  deleteCookie(event, REFRESH_COOKIE, { path: '/' });

  return { ok: true };
});
