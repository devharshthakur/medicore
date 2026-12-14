import { listMedicinesQuerySchema } from '@medcore/shared/schemas';
import { defineHandler } from 'nitro';

import { listMedicines } from '#services/pharmacy.ts';
import { requireVerified } from '#utils/session.ts';
import { readValidatedQuery } from '#utils/validation.ts';

export default defineHandler(async (event) => {
  const actor = await requireVerified(event);
  const query = readValidatedQuery(event, listMedicinesQuerySchema);
  return listMedicines(actor, query);
});
