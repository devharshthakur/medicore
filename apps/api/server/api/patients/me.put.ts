import { upsertOwnPatientProfileSchema } from '@medcore/shared/schemas';
import { defineHandler } from 'nitro';

import { upsertOwnPatientProfile } from '#services/patients.ts';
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
  requirePermission(context, 'patients.self.upsert');
  const body = await readValidatedBody(event, upsertOwnPatientProfileSchema);
  const patient = await upsertOwnPatientProfile(
    context,
    body,
    requestMeta(event),
  );

  return Response.json({ patient });
});
