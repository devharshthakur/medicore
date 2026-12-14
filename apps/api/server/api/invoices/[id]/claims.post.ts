import {
  createInsuranceClaimSchema,
  idParamSchema,
} from '@medcore/shared/schemas';
import { defineHandler } from 'nitro';

import { createInsuranceClaim } from '#services/claims.ts';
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
  const input = await readValidatedBody(event, createInsuranceClaimSchema);
  const claim = await createInsuranceClaim(
    actor,
    id,
    input,
    requestMeta(event),
  );
  return Response.json({ claim }, { status: 201 });
});
