import { idParamSchema } from '@medcore/shared/schemas';
import { defineHandler } from 'nitro';

import { deactivateUser } from '#services/users.ts';
import { requirePermission } from '#utils/permissions.ts';
import {
  assertTrustedOrigin,
  requestMeta,
  requireVerified,
} from '#utils/session.ts';
import { readValidatedParams } from '#utils/validation.ts';

export default defineHandler(async (event) => {
  assertTrustedOrigin(event);
  const context = await requireVerified(event);
  requirePermission(
    context,
    context.user.role === 'super-admin'
      ? 'users.deactivate-admin'
      : 'users.deactivate-staff',
  );
  const { id } = readValidatedParams(event, idParamSchema);
  const user = await deactivateUser(context, id, requestMeta(event));

  return Response.json({ user });
});
