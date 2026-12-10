import { idParamSchema, updatePatientSchema } from '@medcore/shared/schemas';
import { defineHandler } from 'nitro';

import { updatePatient } from '#services/patients.ts';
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
  requirePermission(context, 'patients.update');
  const { id } = readValidatedParams(event, idParamSchema);
  const body = await readValidatedBody(event, updatePatientSchema);
  const patient = await updatePatient(context, id, body, requestMeta(event));

  return Response.json({ patient });
});
