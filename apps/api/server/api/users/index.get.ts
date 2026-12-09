import { listUsersQuerySchema } from '@medcore/shared/schemas';
import { defineHandler } from 'nitro';

import { listUsersForActor } from '#services/users.ts';
import { requirePermission } from '#utils/permissions.ts';
import { requireVerified } from '#utils/session.ts';
import { readValidatedQuery } from '#utils/validation.ts';

export default defineHandler(async (event) => {
  const context = await requireVerified(event);
  requirePermission(context, 'users.list');
  const query = readValidatedQuery(event, listUsersQuerySchema);
  const users = await listUsersForActor(context, query);

  return Response.json({ users });
});
