import { defineHandler } from 'nitro';

import { listAllHospitalsForActor } from '#services/hospitals.ts';
import { requirePermission } from '#utils/permissions.ts';
import { requireVerified } from '#utils/session.ts';

export default defineHandler(async (event) => {
  const context = await requireVerified(event);
  requirePermission(context, 'hospitals.list');
  const hospitals = await listAllHospitalsForActor(context);

  return Response.json({ hospitals });
});
