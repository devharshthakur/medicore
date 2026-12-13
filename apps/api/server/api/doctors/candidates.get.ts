import { listDoctorCandidatesQuerySchema } from '@medcore/shared/schemas';
import { defineHandler } from 'nitro';

import { listDoctorCandidates } from '#services/doctors.ts';
import { requirePermission } from '#utils/permissions.ts';
import { requireVerified } from '#utils/session.ts';
import { readValidatedQuery } from '#utils/validation.ts';

export default defineHandler(async (event) => {
  const context = await requireVerified(event);
  requirePermission(context, 'doctors.candidates');
  const query = readValidatedQuery(event, listDoctorCandidatesQuerySchema);
  const candidates = await listDoctorCandidates(context, query);

  return Response.json({ candidates });
});
