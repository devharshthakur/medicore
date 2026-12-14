import { listInsuranceClaimsQuerySchema } from '@medcore/shared/schemas';
import { defineHandler } from 'nitro';

import { listInsuranceClaims } from '#services/claims.ts';
import { requireVerified } from '#utils/session.ts';
import { readValidatedQuery } from '#utils/validation.ts';

export default defineHandler(async (event) => {
  const actor = await requireVerified(event);
  const query = readValidatedQuery(event, listInsuranceClaimsQuerySchema);
  return listInsuranceClaims(actor, query);
});
