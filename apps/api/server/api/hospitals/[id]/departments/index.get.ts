import {
  idParamSchema,
  listDepartmentsQuerySchema,
} from '@medcore/shared/schemas';
import { defineHandler } from 'nitro';

import { listDepartmentsForHospital } from '#services/departments.ts';
import { requirePermission } from '#utils/permissions.ts';
import { requireVerified } from '#utils/session.ts';
import { readValidatedParams, readValidatedQuery } from '#utils/validation.ts';

export default defineHandler(async (event) => {
  const context = await requireVerified(event);
  requirePermission(context, 'departments.list');
  const { id } = readValidatedParams(event, idParamSchema);
  const query = readValidatedQuery(event, listDepartmentsQuerySchema);
  const departments = await listDepartmentsForHospital(context, id, query);

  return Response.json({ departments });
});
