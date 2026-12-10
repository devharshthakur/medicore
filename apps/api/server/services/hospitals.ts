import {
  createHospital,
  listAllHospitals,
  listVerifiedHospitals,
  verifyHospital,
} from '@medcore/organization/hospitals';
import type { CreateHospitalInput } from '@medcore/shared/schemas';

import { throwOrganizationWorkflowError } from '#utils/organization.ts';
import { requirePermission } from '#utils/permissions.ts';
import type { AuthContext, RequestMeta } from '#utils/session.ts';

export function listPublicVerifiedHospitals() {
  return listVerifiedHospitals();
}

export function listAllHospitalsForActor(actor: AuthContext) {
  requirePermission(actor, 'hospitals.list');

  return listAllHospitals();
}

export async function createHospitalForActor(
  actor: AuthContext,
  input: CreateHospitalInput,
  meta: RequestMeta,
) {
  requirePermission(actor, 'hospitals.create');

  try {
    return await createHospital(input, { actorId: actor.user.id, ...meta });
  } catch (error) {
    throwOrganizationWorkflowError(error);
  }
}

export async function verifyHospitalForActor(
  actor: AuthContext,
  hospitalId: string,
  meta: RequestMeta,
) {
  requirePermission(actor, 'hospitals.verify');

  try {
    return await verifyHospital(hospitalId, {
      actorId: actor.user.id,
      ...meta,
    });
  } catch (error) {
    throwOrganizationWorkflowError(error);
  }
}
