import { idParamSchema, updateLabTestSchema } from '@medcore/shared/schemas';
import { defineHandler } from 'nitro';

import { updateLabTest } from '#services/lab.ts';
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
  const input = await readValidatedBody(event, updateLabTestSchema);
  const test = await updateLabTest(actor, id, input, requestMeta(event));
  return { test };
});
