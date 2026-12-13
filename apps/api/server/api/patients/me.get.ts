import { defineHandler } from 'nitro';

import { getOwnPatientProfile } from '#services/patients.ts';
import { requirePermission } from '#utils/permissions.ts';
import { requireVerified } from '#utils/session.ts';

export default defineHandler(async (event) => {
  const context = await requireVerified(event);
  requirePermission(context, 'patients.self.read');
  const patient = await getOwnPatientProfile(context);

  return Response.json({ patient });
});
