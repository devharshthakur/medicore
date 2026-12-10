import { createInvitationSchema } from '@medcore/shared/schemas';
import { defineHandler } from 'nitro';

import { createInvitationForActor } from '#services/invitations.ts';
import { requirePermission } from '#utils/permissions.ts';
import {
  assertTrustedOrigin,
  requestMeta,
  requireVerified,
} from '#utils/session.ts';
import { readValidatedBody } from '#utils/validation.ts';

export default defineHandler(async (event) => {
  assertTrustedOrigin(event);
  const context = await requireVerified(event);
  requirePermission(context, 'invitations.create');
  const body = await readValidatedBody(event, createInvitationSchema);
  const invitation = await createInvitationForActor(
    context,
    body,
    requestMeta(event),
  );

  return Response.json({ invitation }, { status: 201 });
});
