import {
  createMedicalRecordEntrySchema,
  idParamSchema,
} from '@medcore/shared/schemas';
import { defineHandler } from 'nitro';

import { createMedicalRecordEntry } from '#services/medical-records.ts';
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
  const input = await readValidatedBody(event, createMedicalRecordEntrySchema);
  const entry = await createMedicalRecordEntry(
    actor,
    id,
    input,
    requestMeta(event),
  );
  return Response.json(
    { entry },
    {
      status: 201,
      headers: { 'cache-control': 'no-store' },
    },
  );
});
