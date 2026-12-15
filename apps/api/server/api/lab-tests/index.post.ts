import { createLabTestSchema } from '@medcore/shared/schemas';
import { defineHandler } from 'nitro';

import { createLabTest } from '#services/lab.ts';
import {
  assertTrustedOrigin,
  requestMeta,
  requireVerified,
} from '#utils/session.ts';
import { readValidatedBody } from '#utils/validation.ts';

export default defineHandler(async (event) => {
  assertTrustedOrigin(event);
  const actor = await requireVerified(event);
  const input = await readValidatedBody(event, createLabTestSchema);
  const test = await createLabTest(actor, input, requestMeta(event));
  return Response.json({ test }, { status: 201 });
});
