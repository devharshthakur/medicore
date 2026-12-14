import { idParamSchema } from '@medcore/shared/schemas';
import { defineHandler } from 'nitro';

import { receiveLabOrder } from '#services/lab.ts';
import {
  assertTrustedOrigin,
  requestMeta,
  requireVerified,
} from '#utils/session.ts';
import { readValidatedParams } from '#utils/validation.ts';

export default defineHandler(async (event) => {
  assertTrustedOrigin(event);
  const actor = await requireVerified(event);
  const { id } = readValidatedParams(event, idParamSchema);
  const order = await receiveLabOrder(actor, id, requestMeta(event));
  return { order };
});
