import { defineHandler } from 'nitro';
import { createHospital } from '@medcore/organization/hospitals';
import { z } from 'zod';
import { assertTrustedOrigin, requestMeta, requireVerified } from '#utils/session.ts';
import { throwOrganizationWorkflowError } from '#utils/organization.ts';
import { requirePermission } from '#utils/permissions.ts';
import { readValidatedBody } from '#utils/validation.ts';

const bodySchema = z.object({
  name: z.string().trim().min(2).max(120),
  slug: z
    .string()
    .trim()
    .min(2)
    .max(80)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Use lowercase letters, numbers, and single hyphens')
    .optional(),
});

export default defineHandler(async (event) => {
  assertTrustedOrigin(event);
  const context = await requireVerified(event);
  requirePermission(context, 'hospitals.create');

  const body = await readValidatedBody(event, bodySchema);
  let hospital;

  try {
    hospital = await createHospital(body, { actorId: context.user.id, ...requestMeta(event) });
  } catch (error) {
    throwOrganizationWorkflowError(error);
  }

  return Response.json({ hospital }, { status: 201 });
});
