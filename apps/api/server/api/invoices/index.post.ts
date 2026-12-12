import { createInvoiceSchema } from '@medcore/shared/schemas';
import { defineHandler } from 'nitro';

import { createInvoice } from '#services/invoices.ts';
import {
  assertTrustedOrigin,
  requestMeta,
  requireVerified,
} from '#utils/session.ts';
import { readValidatedBody } from '#utils/validation.ts';

export default defineHandler(async (event) => {
  assertTrustedOrigin(event);
  const actor = await requireVerified(event);
  const input = await readValidatedBody(event, createInvoiceSchema);
  const invoice = await createInvoice(actor, input, requestMeta(event));
  return Response.json(
    { invoice },
    { status: 201, headers: { 'cache-control': 'no-store' } },
  );
});
