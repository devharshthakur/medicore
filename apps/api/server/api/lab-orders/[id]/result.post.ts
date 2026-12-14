import { idParamSchema, submitLabResultSchema } from '@medcore/shared/schemas';
import { defineHandler } from 'nitro';

import { submitLabResult } from '#services/lab.ts';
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
  const input = await readValidatedBody(event, submitLabResultSchema);
  const order = await submitLabResult(actor, id, input, requestMeta(event));
  return { order };
});
