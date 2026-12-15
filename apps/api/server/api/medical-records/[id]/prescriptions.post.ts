import {
  createPrescriptionSchema,
  idParamSchema,
} from '@medcore/shared/schemas';
import { defineHandler } from 'nitro';

import { createPrescription } from '#services/prescriptions.ts';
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
  const input = await readValidatedBody(event, createPrescriptionSchema);
  const prescription = await createPrescription(
    actor,
    id,
    input,
    requestMeta(event),
  );
  return Response.json({ prescription }, { status: 201 });
});
