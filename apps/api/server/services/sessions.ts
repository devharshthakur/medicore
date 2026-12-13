import { db, schema, writeAudit } from '@medcore/db';
import type { SessionSummaryDto } from '@medcore/shared/types';
import { and, eq, gt } from 'drizzle-orm';

import { AppError } from '#utils/app-error.ts';
import type { AuthContext, RequestMeta } from '#utils/session.ts';

export async function listActiveSessions(
  userId: string,
  currentSessionId: string,
): Promise<SessionSummaryDto[]> {
  const sessions = await db
    .select({
      id: schema.session.id,
      createdAt: schema.session.createdAt,
      expiresAt: schema.session.expiresAt,
      ipAddress: schema.session.ipAddress,
      userAgent: schema.session.userAgent,
    })
    .from(schema.session)
    .where(
      and(
        eq(schema.session.userId, userId),
        gt(schema.session.expiresAt, new Date()),
      ),
    );

  return sessions.map((item) => ({
    ...item,
    current: item.id === currentSessionId,
  }));
}

export async function revokeAllUserSessions(
  context: AuthContext,
  meta: RequestMeta,
): Promise<void> {
  await db
    .delete(schema.session)
    .where(eq(schema.session.userId, context.user.id));

  await writeAudit({
    actorId: context.user.id,
    hospitalId: context.user.hospitalId,
    action: 'auth.logout-all',
    entityType: 'user',
    entityId: context.user.id,
    ipAddress: meta.ipAddress,
    userAgent: meta.userAgent,
  });
}

export async function revokeUserSession(
  context: AuthContext,
  sessionId: string,
  meta: RequestMeta,
): Promise<{ revokedCurrent: boolean }> {
  const [deleted] = await db
    .delete(schema.session)
    .where(
      and(
        eq(schema.session.id, sessionId),
        eq(schema.session.userId, context.user.id),
      ),
    )
    .returning({ id: schema.session.id });

  if (!deleted) {
    throw new AppError({
      status: 404,
      code: 'SESSION_NOT_FOUND',
      message: 'Session not found',
    });
  }

  await writeAudit({
    actorId: context.user.id,
    hospitalId: context.user.hospitalId,
    action: 'auth.logout',
    entityType: 'session',
    entityId: sessionId,
    ipAddress: meta.ipAddress,
    userAgent: meta.userAgent,
  });

  return { revokedCurrent: sessionId === context.session.id };
}
