import {
  hospitalDepartmentParamSchema,
  updateDepartmentSchema,
} from '@medcore/shared/schemas';
import { defineHandler } from 'nitro';

import { updateDepartment } from '#services/departments.ts';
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
  requirePermission(context, 'departments.update');
  const { id, departmentId } = readValidatedParams(
    event,
    hospitalDepartmentParamSchema,
  );
  const body = await readValidatedBody(event, updateDepartmentSchema);
  const department = await updateDepartment(
    context,
    id,
    departmentId,
    body,
    requestMeta(event),
  );

  return Response.json({ department });
});
