import { db, schema } from '@medcore/db';
import type { AuthUserDto } from '@medcore/shared/types';
import { eq } from 'drizzle-orm';
import { defineHandler } from 'nitro';

import { requireAuth } from '#utils/session.ts';

export default defineHandler(async (event) => {
  const { user } = await requireAuth(event);
  let hospitalName: string | null = null;

  if (user.hospitalId) {
    const [organization] = await db
      .select({ name: schema.organization.name })
      .from(schema.organization)
      .where(eq(schema.organization.id, user.hospitalId))
      .limit(1);
    hospitalName = organization?.name ?? null;
  }

  const payload: AuthUserDto = {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    hospitalId: user.hospitalId ?? null,
    hospitalName,
    emailVerified: user.emailVerified,
  };

  return Response.json(payload);
});
