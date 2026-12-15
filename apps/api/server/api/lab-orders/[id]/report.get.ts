import { idParamSchema } from '@medcore/shared/schemas';
import { defineHandler } from 'nitro';

import { downloadLabReport } from '#services/lab.ts';
import { requireVerified } from '#utils/session.ts';
import { readValidatedParams } from '#utils/validation.ts';

export default defineHandler(async (event) => {
  const actor = await requireVerified(event);
  const { id } = readValidatedParams(event, idParamSchema);
  const file = await downloadLabReport(actor, id);
  return new Response(new Uint8Array(file.data), {
    headers: {
      'content-type': file.contentType,
      'content-disposition': `attachment; filename="${file.fileName.replaceAll('"', '')}"`,
      'cache-control': 'no-store',
    },
  });
});
