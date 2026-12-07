import { eq } from 'drizzle-orm';
import { defineHandler } from 'nitro';
import { db, schema } from '@medcore/db';

export default defineHandler(async () => {
  const hospitals = await db.select({ id: schema.hospital.id, name: schema.organization.name }).from(schema.hospital).innerJoin(schema.organization, eq(schema.hospital.id, schema.organization.id)).where(eq(schema.hospital.status, 'verified'));

  return Response.json({ hospitals });
});
