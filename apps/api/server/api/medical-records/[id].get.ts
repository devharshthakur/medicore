import { idParamSchema } from '@medcore/shared/schemas';
import { defineHandler } from 'nitro';

import { listPatientMedicalRecords } from '#services/medical-records.ts';
import { requireVerified } from '#utils/session.ts';
import { readValidatedParams } from '#utils/validation.ts';

export default defineHandler(async (event) => {
  const actor = await requireVerified(event);
  const { id } = readValidatedParams(event, idParamSchema);
  const body = await listPatientMedicalRecords(actor, id);
  return Response.json(body, {
    headers: { 'cache-control': 'no-store' },
  });
});
