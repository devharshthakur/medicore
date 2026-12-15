import { idParamSchema } from '@medcore/shared/schemas';
import { defineHandler } from 'nitro';

import { generatePrescriptionPdf } from '#services/prescriptions.ts';
import { requireVerified } from '#utils/session.ts';
import { readValidatedParams } from '#utils/validation.ts';

export default defineHandler(async (event) => {
  const actor = await requireVerified(event);
  const { id } = readValidatedParams(event, idParamSchema);
  const pdf = await generatePrescriptionPdf(actor, id);
  return new Response(new Uint8Array(pdf), {
    headers: {
      'content-type': 'application/pdf',
      'content-disposition': `attachment; filename="prescription-${id}.pdf"`,
      'cache-control': 'no-store',
    },
  });
});
