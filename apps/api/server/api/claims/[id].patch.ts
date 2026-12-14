import {
  decideInsuranceClaimSchema,
  idParamSchema,
} from '@medcore/shared/schemas';
import { defineHandler } from 'nitro';

import { decideInsuranceClaim } from '#services/claims.ts';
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
  const input = await readValidatedBody(event, decideInsuranceClaimSchema);
  const claim = await decideInsuranceClaim(
    actor,
    id,
    input,
    requestMeta(event),
  );
  return { claim };
});
