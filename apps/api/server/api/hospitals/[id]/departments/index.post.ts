import { createDepartmentSchema, idParamSchema } from '@medcore/shared/schemas';
import { defineHandler } from 'nitro';

import { createDepartment } from '#services/departments.ts';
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
  requirePermission(context, 'departments.create');
  const { id } = readValidatedParams(event, idParamSchema);
  const body = await readValidatedBody(event, createDepartmentSchema);
  const department = await createDepartment(
    context,
    id,
    body,
    requestMeta(event),
  );

  return Response.json({ department }, { status: 201 });
});
