import { listBedsQuerySchema } from '@medcore/shared/schemas';
import { defineHandler } from 'nitro';

import { listBeds } from '#services/rooms.ts';
import { requireVerified } from '#utils/session.ts';
import { readValidatedQuery } from '#utils/validation.ts';

export default defineHandler(async (event) => {
  const actor = await requireVerified(event);
  const query = readValidatedQuery(event, listBedsQuerySchema);
  return listBeds(actor, query);
});
