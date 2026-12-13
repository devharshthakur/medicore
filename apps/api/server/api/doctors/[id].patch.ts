import { idParamSchema, updateDoctorSchema } from '@medcore/shared/schemas';
import { defineHandler } from 'nitro';

import { updateDoctor } from '#services/doctors.ts';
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
  requirePermission(context, 'doctors.update');
  const { id } = readValidatedParams(event, idParamSchema);
  const body = await readValidatedBody(event, updateDoctorSchema);
  const doctor = await updateDoctor(context, id, body, requestMeta(event));

  return Response.json({ doctor });
});
