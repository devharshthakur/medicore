import { defineHandler } from 'nitro';
import { HTTPError, getRouterParam } from 'nitro/h3';
import { verifyHospital } from '@medcore/organization/hospitals';
import { assertTrustedOrigin, requestMeta, requireVerified } from '#utils/session.ts';
import { throwOrganizationWorkflowError } from '#utils/organization.ts';
import { requirePermission } from '#utils/permissions.ts';

export default defineHandler(async (event) => {
  assertTrustedOrigin(event);
  const context = await requireVerified(event);
  requirePermission(context, 'hospitals.verify');

  const id = getRouterParam(event, 'id');

  if (!id) {
    throw new HTTPError({ status: 400, message: 'Hospital id is required' });
  }

  let hospital;

  try {
    hospital = await verifyHospital(id, { actorId: context.user.id, ...requestMeta(event) });
  } catch (error) {
    throwOrganizationWorkflowError(error);
  }

  return Response.json({ hospital });
});
