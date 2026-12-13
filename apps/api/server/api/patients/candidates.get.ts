import { listPatientCandidatesQuerySchema } from '@medcore/shared/schemas';
import { defineHandler } from 'nitro';

import { listPatientCandidates } from '#services/patients.ts';
import { requirePermission } from '#utils/permissions.ts';
import { requireVerified } from '#utils/session.ts';
import { readValidatedQuery } from '#utils/validation.ts';

export default defineHandler(async (event) => {
  const context = await requireVerified(event);
  requirePermission(context, 'patients.candidates');
  const query = readValidatedQuery(event, listPatientCandidatesQuerySchema);
  const candidates = await listPatientCandidates(context, query);

  return Response.json({ candidates });
});
