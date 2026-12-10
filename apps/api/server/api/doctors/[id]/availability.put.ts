import {
  idParamSchema,
  replaceDoctorAvailabilitySchema,
} from '@medcore/shared/schemas';
import { defineHandler } from 'nitro';

import { replaceDoctorAvailability } from '#services/doctors.ts';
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
  requirePermission(context, 'doctors.availability.write');
  const { id } = readValidatedParams(event, idParamSchema);
  const body = await readValidatedBody(event, replaceDoctorAvailabilitySchema);
  const availability = await replaceDoctorAvailability(
    context,
    id,
    body,
    requestMeta(event),
  );

  return Response.json({ availability });
});
