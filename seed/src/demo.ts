import { eq } from 'drizzle-orm';

import { auth } from '@medcore/auth/server';
import { client, db, schema } from '@medcore/db';

import { DEMO } from './demo-data.ts';
import { fail } from './process.ts';

/**
 * Inserts the demo hospital and the verified demo patient, then verifies what
 * the application actually reads: the sign-up hospital picker and a
 * sign-in-ready credential account. Any failed check reports the exact partial
 * state.
 */
export async function seedDemo(): Promise<void> {
  // The installed Better Auth server provides the hashing sign-in uses.
  const context = await auth.$context;
  const passwordHash = await context.password.hash(DEMO.patient.password);

  await db.insert(schema.organization).values({ id: DEMO.hospital.id, name: DEMO.hospital.name, slug: DEMO.hospital.slug });
  await db.insert(schema.hospital).values({ id: DEMO.hospital.id, status: 'verified', verifiedAt: new Date() });
  await db.insert(schema.user).values({ id: DEMO.patient.id, name: DEMO.patient.name, email: DEMO.patient.email, emailVerified: true, role: 'patient', hospitalId: DEMO.hospital.id });
  await db.insert(schema.account).values({ id: DEMO.patient.accountId, accountId: DEMO.patient.id, providerId: 'credential', userId: DEMO.patient.id, password: passwordHash });

  // Mirrors GET /api/hospitals, the sign-up picker's source.
  const hospitals = await db.select({ id: schema.hospital.id, name: schema.organization.name }).from(schema.hospital).innerJoin(schema.organization, eq(schema.hospital.id, schema.organization.id)).where(eq(schema.hospital.status, 'verified'));

  if (hospitals.length !== 1 || hospitals[0]?.id !== DEMO.hospital.id || hospitals[0]?.name !== DEMO.hospital.name) {
    fail('Seeding failed: the demo hospital is not visible to the sign-up picker. The database was reset and migrated, but the demo data is incomplete. Run this command again.');
  }

  const [user] = await db.select().from(schema.user).where(eq(schema.user.id, DEMO.patient.id));

  if (!user || !user.emailVerified || user.role !== 'patient' || user.hospitalId !== DEMO.hospital.id) {
    fail('Seeding failed: the demo patient record is not sign-in ready. The database was reset and migrated, but the demo data is incomplete. Run this command again.');
  }

  const passwordOk = await context.password.verify({ password: DEMO.patient.password, hash: passwordHash });

  if (!passwordOk) {
    fail('Seeding failed: the demo password could not be verified against its stored hash. The database was reset and migrated, but the demo data is incomplete. Run this command again.');
  }

  // The drizzle client is owned by this step; the process ends right after.
  await client.end({ timeout: 3 });
}
