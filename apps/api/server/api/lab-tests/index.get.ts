import { listLabTestsQuerySchema } from '@medcore/shared/schemas';
import { defineHandler } from 'nitro';

import { listLabTests } from '#services/lab.ts';
import { requireVerified } from '#utils/session.ts';
import { readValidatedQuery } from '#utils/validation.ts';

export default defineHandler(async (event) => {
  const actor = await requireVerified(event);
  const query = readValidatedQuery(event, listLabTestsQuerySchema);
  return listLabTests(actor, query);
});
