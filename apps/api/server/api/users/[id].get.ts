import { idParamSchema } from '@medcore/shared/schemas';
import { defineHandler } from 'nitro';

import { getUserProfile } from '#services/users.ts';
import { requireAuth } from '#utils/session.ts';
import { readValidatedParams } from '#utils/validation.ts';

export default defineHandler(async (event) => {
  const context = await requireAuth(event);
  const { id } = readValidatedParams(event, idParamSchema);
  const user = await getUserProfile(context, id);

  return Response.json({ user });
});
