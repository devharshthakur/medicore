import { listInvitationsQuerySchema } from '@medcore/shared/schemas';
import { defineHandler } from 'nitro';

import { listInvitationsForActor } from '#services/invitations.ts';
import { requirePermission } from '#utils/permissions.ts';
import { requireVerified } from '#utils/session.ts';
import { readValidatedQuery } from '#utils/validation.ts';

export default defineHandler(async (event) => {
  const context = await requireVerified(event);
  requirePermission(context, 'invitations.list');
  const query = readValidatedQuery(event, listInvitationsQuerySchema);
  const invitations = await listInvitationsForActor(context, query);

  return Response.json({ invitations });
});
