import { idParamSchema } from '@medcore/shared/schemas';
import { defineHandler } from 'nitro';

import { getLabOrder } from '#services/lab.ts';
import { requireVerified } from '#utils/session.ts';
import { readValidatedParams } from '#utils/validation.ts';

export default defineHandler(async (event) => {
  const actor = await requireVerified(event);
  const { id } = readValidatedParams(event, idParamSchema);
  const order = await getLabOrder(actor, id);
  return { order };
});
