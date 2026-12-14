import { listLabOrdersQuerySchema } from '@medcore/shared/schemas';
import { defineHandler } from 'nitro';

import { listLabOrders } from '#services/lab.ts';
import { requireVerified } from '#utils/session.ts';
import { readValidatedQuery } from '#utils/validation.ts';

export default defineHandler(async (event) => {
  const actor = await requireVerified(event);
  const query = readValidatedQuery(event, listLabOrdersQuerySchema);
  return listLabOrders(actor, query);
});
