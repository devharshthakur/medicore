import { listDoctorsQuerySchema } from '@medcore/shared/schemas';
import { defineHandler } from 'nitro';

import { listDoctorsForActor } from '#services/doctors.ts';
import { requirePermission } from '#utils/permissions.ts';
import { requireVerified } from '#utils/session.ts';
import { readValidatedQuery } from '#utils/validation.ts';

export default defineHandler(async (event) => {
  const context = await requireVerified(event);
  requirePermission(context, 'doctors.list');
  const query = readValidatedQuery(event, listDoctorsQuerySchema);
  const doctors = await listDoctorsForActor(context, query);

  return Response.json({ doctors });
});
