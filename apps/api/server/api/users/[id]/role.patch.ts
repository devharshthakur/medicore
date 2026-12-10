import { idParamSchema, updateUserRoleSchema } from '@medcore/shared/schemas';
import { defineHandler } from 'nitro';

import { updateStaffRole } from '#services/users.ts';
import { requirePermission } from '#utils/permissions.ts';
import {
  assertTrustedOrigin,
  requestMeta,
  requireVerified,
} from '#utils/session.ts';
import { readValidatedBody, readValidatedParams } from '#utils/validation.ts';

export default defineHandler(async (event) => {
  assertTrustedOrigin(event);
  const context = await requireVerified(event);
  requirePermission(context, 'users.role-change');
  const { id } = readValidatedParams(event, idParamSchema);
  const body = await readValidatedBody(event, updateUserRoleSchema);
  const user = await updateStaffRole(
    context,
    id,
    body.role,
    requestMeta(event),
  );

  return Response.json({ user });
});
