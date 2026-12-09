import { acceptInvitationSchema } from '@medcore/shared/schemas';
import { defineHandler } from 'nitro';

import { acceptInvitationRequest } from '#services/invitations.ts';
import { assertTrustedOrigin, requestMeta } from '#utils/session.ts';
import { readValidatedBody } from '#utils/validation.ts';

export default defineHandler(async (event) => {
  assertTrustedOrigin(event);
  const body = await readValidatedBody(event, acceptInvitationSchema);
  const payload = await acceptInvitationRequest(body, requestMeta(event));

  return Response.json(payload, { status: 201 });
});
