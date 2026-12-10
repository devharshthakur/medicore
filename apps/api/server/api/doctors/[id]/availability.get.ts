import { idParamSchema } from '@medcore/shared/schemas';
import { defineHandler } from 'nitro';

import { getDoctorAvailability } from '#services/doctors.ts';
import { requirePermission } from '#utils/permissions.ts';
import { requireVerified } from '#utils/session.ts';
import { readValidatedParams } from '#utils/validation.ts';

export default defineHandler(async (event) => {
  const context = await requireVerified(event);
  requirePermission(context, 'doctors.availability.read');
  const { id } = readValidatedParams(event, idParamSchema);
  const availability = await getDoctorAvailability(context, id);

  return Response.json({ availability });
});
