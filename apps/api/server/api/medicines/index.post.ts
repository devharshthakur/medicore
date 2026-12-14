import { createMedicineSchema } from '@medcore/shared/schemas';
import { defineHandler } from 'nitro';

import { createMedicine } from '#services/pharmacy.ts';
import {
  assertTrustedOrigin,
  requestMeta,
  requireVerified,
} from '#utils/session.ts';
import { readValidatedBody } from '#utils/validation.ts';

export default defineHandler(async (event) => {
  assertTrustedOrigin(event);
  const actor = await requireVerified(event);
  const input = await readValidatedBody(event, createMedicineSchema);
  const medicine = await createMedicine(actor, input, requestMeta(event));
  return Response.json({ medicine }, { status: 201 });
});
