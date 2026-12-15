import { listPrescriptionsQuerySchema } from '@medcore/shared/schemas';
import { defineHandler } from 'nitro';

import { listPrescriptions } from '#services/prescriptions.ts';
import { requireVerified } from '#utils/session.ts';
import { readValidatedQuery } from '#utils/validation.ts';

export default defineHandler(async (event) => {
  const actor = await requireVerified(event);
  const query = readValidatedQuery(event, listPrescriptionsQuerySchema);
  return listPrescriptions(actor, query);
});
