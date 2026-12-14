import { defineHandler } from 'nitro';

import { AppError } from '#errors/app.ts';
import { uploadDoctorSignature } from '#services/prescriptions.ts';
import {
  assertTrustedOrigin,
  requestMeta,
  requireVerified,
} from '#utils/session.ts';

export default defineHandler(async (event) => {
  assertTrustedOrigin(event);
  const actor = await requireVerified(event);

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
      message: 'A signature image upload is required',
    });
  }

  const result = await uploadDoctorSignature(
    actor,
    {
      name: file.name,
      type: file.type,
      size: file.size,
      data: Buffer.from(await file.arrayBuffer()),
    },
    requestMeta(event),
  );
  return result;
});
