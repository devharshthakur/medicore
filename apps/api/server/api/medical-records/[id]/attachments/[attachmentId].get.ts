import { recordAttachmentParamSchema } from '@medcore/shared/schemas';
import { defineHandler } from 'nitro';

import { downloadMedicalRecordAttachment } from '#services/medical-records.ts';
import { requireVerified } from '#utils/session.ts';
import { readValidatedParams } from '#utils/validation.ts';

export default defineHandler(async (event) => {
  const actor = await requireVerified(event);
  const { id, attachmentId } = readValidatedParams(
    event,
    recordAttachmentParamSchema,
  );
  const file = await downloadMedicalRecordAttachment(actor, id, attachmentId);
  return new Response(new Uint8Array(file.data), {
    headers: {
      'content-type': file.contentType,
      'content-disposition': `attachment; filename="${file.fileName.replaceAll('"', '')}"`,
      'cache-control': 'no-store',
    },
  });
});
