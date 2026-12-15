import { idParamSchema, updateMedicineSchema } from '@medcore/shared/schemas';
import { defineHandler } from 'nitro';

import { updateMedicine } from '#services/pharmacy.ts';
import {
  assertTrustedOrigin,
  requestMeta,
  requireVerified,
} from '#utils/session.ts';
import { readValidatedBody, readValidatedParams } from '#utils/validation.ts';

export default defineHandler(async (event) => {
  assertTrustedOrigin(event);
  const actor = await requireVerified(event);
  const { id } = readValidatedParams(event, idParamSchema);
  const input = await readValidatedBody(event, updateMedicineSchema);
  const medicine = await updateMedicine(actor, id, input, requestMeta(event));
  return { medicine };
});
