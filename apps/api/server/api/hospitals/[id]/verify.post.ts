import { db, schema } from '@medcore/db';
import { eq } from 'drizzle-orm';
import { defineHandler } from 'nitro';
import { HTTPError, getRouterParam } from 'nitro/h3';
import { assertTrustedOrigin, recordAudit, requireVerified } from '#utils/session.ts';
import { requirePermission } from '#utils/permissions.ts';

export default defineHandler(async (event) => {
  assertTrustedOrigin(event);
  const context = await requireVerified(event);
  requirePermission(context, 'hospitals.verify');

  const id = getRouterParam(event, 'id');

  if (!id) {
    throw new HTTPError({ status: 400, message: 'Hospital id is required' });
  }

  const [row] = await db.select({ hospital: schema.hospital, name: schema.organization.name }).from(schema.hospital).innerJoin(schema.organization, eq(schema.hospital.id, schema.organization.id)).where(eq(schema.hospital.id, id)).limit(1);

  if (!row) {
    throw new HTTPError({ status: 404, message: 'Hospital not found' });
  }

  if (row.hospital.status === 'suspended') {
    throw new HTTPError({ status: 409, message: 'A suspended hospital cannot be verified' });
  }

  if (row.hospital.status === 'verified') {
    return Response.json({ hospital: { id, name: row.name, status: row.hospital.status, verifiedAt: row.hospital.verifiedAt } });
  }

  const [updated] = await db.update(schema.hospital).set({ status: 'verified', verifiedAt: new Date() }).where(eq(schema.hospital.id, id)).returning();

  await recordAudit(event, {
    actorId: context.user.id,
    hospitalId: id,
    action: 'hospital.verify',
    entityType: 'hospital',
    entityId: id,
  });

  return Response.json({ hospital: { id, name: row.name, status: updated?.status, verifiedAt: updated?.verifiedAt } });
});
