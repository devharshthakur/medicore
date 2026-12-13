import { idParamSchema } from '@medcore/shared/schemas';
import { defineHandler } from 'nitro';

import { recordCashPayment } from '#services/invoices.ts';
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
  const invoice = await recordCashPayment(actor, id, requestMeta(event));
  return Response.json(
    { invoice },
    { headers: { 'cache-control': 'no-store' } },
  );
});
