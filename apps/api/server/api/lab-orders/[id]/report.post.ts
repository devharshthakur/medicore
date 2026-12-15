import { idParamSchema } from '@medcore/shared/schemas';
import { defineHandler } from 'nitro';

import { AppError } from '#errors/app.ts';
import { uploadLabReport } from '#services/lab.ts';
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

  let file: File | null = null;
  try {
    const form = await event.req.formData();
    const value = form.get('file');
    if (value instanceof File) {
      file = value;
    }
  } catch {
    file = null;
  }
  if (!file) {
    throw new AppError({
      status: 400,
      code: 'BAD_REQUEST',
      message: 'A report file upload is required',
    });
  }

  const order = await uploadLabReport(
    actor,
    id,
    {
      name: file.name,
      type: file.type,
      size: file.size,
      data: Buffer.from(await file.arrayBuffer()),
    },
    requestMeta(event),
  );
  return { order };
});
