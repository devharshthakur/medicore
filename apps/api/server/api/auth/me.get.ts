import type { AuthUserDto } from '@medcore/shared/types';
import { defineHandler } from 'nitro';

import { requireAuth } from '#utils/session.ts';

export default defineHandler(async (event) => {
  const { user } = await requireAuth(event);
  const payload: AuthUserDto = {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    hospitalId: user.hospitalId ?? null,
    emailVerified: user.emailVerified,
  };

  return Response.json(payload);
});
