import { idParamSchema } from '@medcore/shared/schemas';
import { defineHandler } from 'nitro';

import { getPrescription } from '#services/prescriptions.ts';
import { requireVerified } from '#utils/session.ts';
import { readValidatedParams } from '#utils/validation.ts';

export default defineHandler(async (event) => {
  const actor = await requireVerified(event);
  const { id } = readValidatedParams(event, idParamSchema);
  const prescription = await getPrescription(actor, id);
  return { prescription };
});
