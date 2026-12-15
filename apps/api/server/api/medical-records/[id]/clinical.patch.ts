import {
  idParamSchema,
  updateMedicalRecordClinicalSchema,
} from '@medcore/shared/schemas';
import { defineHandler } from 'nitro';

import { updateMedicalRecordClinical } from '#services/medical-records.ts';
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
  const input = await readValidatedBody(
    event,
    updateMedicalRecordClinicalSchema,
  );
  const record = await updateMedicalRecordClinical(
    actor,
    id,
    input,
    requestMeta(event),
  );
  return Response.json(
    { record },
    { headers: { 'cache-control': 'no-store' } },
  );
});
