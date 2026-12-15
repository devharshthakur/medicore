import { createLabOrderSchema, idParamSchema } from '@medcore/shared/schemas';
import { defineHandler } from 'nitro';

import { createLabOrder } from '#services/lab.ts';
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
  const input = await readValidatedBody(event, createLabOrderSchema);
  const order = await createLabOrder(actor, id, input, requestMeta(event));
  return Response.json({ order }, { status: 201 });
});
