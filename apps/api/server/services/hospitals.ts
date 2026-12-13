import {
  createHospital,
  listAllHospitals,
  listVerifiedHospitals,
  verifyHospital,
} from '@medcore/organization/hospitals';
import type { CreateHospitalInput } from '@medcore/shared/schemas';
import { db, schema, writeAudit } from '@medcore/db';
import { eq } from 'drizzle-orm';

import { AppError } from '#utils/app-error.ts';
import { throwOrganizationWorkflowError } from '#utils/organization.ts';
import { requirePermission } from '#utils/permissions.ts';
import {
  requireHospitalScope,
  type AuthContext,
  type RequestMeta,
} from '#utils/session.ts';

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

export async function updateHospitalTimeZone(
  actor: AuthContext,
  hospitalId: string,
  timeZone: string,
  meta: RequestMeta,
) {
  requirePermission(actor, 'hospitals.update-time-zone');
  requireHospitalScope(actor, hospitalId);

  return db.transaction(async (tx) => {
    const [hospital] = await tx
      .update(schema.hospital)
      .set({ timeZone })
      .where(eq(schema.hospital.id, hospitalId))
      .returning({
        id: schema.hospital.id,
        timeZone: schema.hospital.timeZone,
      });
    if (!hospital) {
      throw new AppError({
        status: 404,
        code: 'HOSPITAL_NOT_FOUND',
        message: 'Hospital not found',
      });
    }
    await writeAudit(
      {
        actorId: actor.user.id,
        hospitalId,
        action: 'hospital.time_zone.update',
        entityType: 'hospital',
        entityId: hospitalId,
        ...meta,
        metadata: { timeZone },
      },
      tx,
    );
    return hospital;
  });
}
