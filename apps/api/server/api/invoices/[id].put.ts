import {
  idParamSchema,
  replaceInvoiceItemsSchema,
} from '@medcore/shared/schemas';
import { defineHandler } from 'nitro';

import { replaceInvoiceItems } from '#services/invoices.ts';
import {
  assertTrustedOrigin,
  requestMeta,
  requireVerified,
} from '#utils/session.ts';
import { readValidatedParams, readValidatedBody } from '#utils/validation.ts';

export default defineHandler(async (event) => {
  assertTrustedOrigin(event);
  const actor = await requireVerified(event);
  const { id } = readValidatedParams(event, idParamSchema);
  const input = await readValidatedBody(event, replaceInvoiceItemsSchema);
  const invoice = await replaceInvoiceItems(
    actor,
    id,
    input,
    requestMeta(event),
  );
  return Response.json(
    { invoice },
    { headers: { 'cache-control': 'no-store' } },
  );
});
