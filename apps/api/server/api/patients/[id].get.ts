import { idParamSchema } from '@medcore/shared/schemas';
import { defineHandler } from 'nitro';

import { getPatientForActor } from '#services/patients.ts';
import { requirePermission } from '#utils/permissions.ts';
import { requireVerified } from '#utils/session.ts';
import { readValidatedParams } from '#utils/validation.ts';

export default defineHandler(async (event) => {
  const context = await requireVerified(event);
  requirePermission(context, 'patients.read');
  const { id } = readValidatedParams(event, idParamSchema);
  const patient = await getPatientForActor(context, id);

  return Response.json({ patient });
});
