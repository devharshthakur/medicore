import { db, schema } from '@medcore/db';
import { and, eq, gt } from 'drizzle-orm';
import { defineHandler } from 'nitro';
import { requireVerified } from '#utils/session.ts';

export default defineHandler(async (event) => {
  const { user, session } = await requireVerified(event);
  const sessions = await db
    .select({
      id: schema.session.id,
      createdAt: schema.session.createdAt,
      expiresAt: schema.session.expiresAt,
      ipAddress: schema.session.ipAddress,
      userAgent: schema.session.userAgent,
    })
    .from(schema.session)
    .where(and(eq(schema.session.userId, user.id), gt(schema.session.expiresAt, new Date())));

  return sessions.map((item) => ({ ...item, current: item.id === session.id }));
});
