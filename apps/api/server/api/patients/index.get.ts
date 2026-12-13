import { listPatientsQuerySchema } from '@medcore/shared/schemas';
import { defineHandler } from 'nitro';

import { listPatientsForActor } from '#services/patients.ts';
import { requirePermission } from '#utils/permissions.ts';
import { requireVerified } from '#utils/session.ts';
import { readValidatedQuery } from '#utils/validation.ts';

export default defineHandler(async (event) => {
  const context = await requireVerified(event);
  requirePermission(context, 'patients.list');
  const query = readValidatedQuery(event, listPatientsQuerySchema);
  const patients = await listPatientsForActor(context, query);

  return Response.json({ patients });
});
