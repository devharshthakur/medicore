import {
  createMedicineBatchSchema,
  idParamSchema,
} from '@medcore/shared/schemas';
import { defineHandler } from 'nitro';

import { createMedicineBatch } from '#services/pharmacy.ts';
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
  const input = await readValidatedBody(event, createMedicineBatchSchema);
  const medicine = await createMedicineBatch(
    actor,
    id,
    input,
    requestMeta(event),
  );
  return Response.json({ medicine }, { status: 201 });
});
