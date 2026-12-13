import { createPatientSchema } from '@medcore/shared/schemas';
import { defineHandler } from 'nitro';

import { createPatient } from '#services/patients.ts';
import { requirePermission } from '#utils/permissions.ts';
import {
  assertTrustedOrigin,
  requestMeta,
  requireVerified,
} from '#utils/session.ts';
import { readValidatedBody } from '#utils/validation.ts';

export default defineHandler(async (event) => {
  assertTrustedOrigin(event);
  const context = await requireVerified(event);
  requirePermission(context, 'patients.create');
  const body = await readValidatedBody(event, createPatientSchema);
  const patient = await createPatient(context, body, requestMeta(event));

  return Response.json({ patient }, { status: 201 });
});
