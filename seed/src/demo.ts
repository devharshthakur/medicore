import { eq, inArray } from 'drizzle-orm';

import { auth } from '@medcore/auth/server';
import { closeDatabase, db, schema } from '@medcore/db';

import { DEMO } from './demo-data.ts';
import { fail } from './process.ts';

export async function seedDemo(): Promise<void> {
  const context = await auth.$context;
  const passwordHash = await context.password.hash(DEMO.password);
  const superAdmin = DEMO.accounts.find(
    (account) => account.role === 'super-admin',
  );

  if (!superAdmin) {
    fail(
      'Seeding failed: demo account fixture is missing a super-admin record.',
    );
  }

  await db.transaction(async (tx) => {
    await tx.insert(schema.organization).values({
      id: DEMO.hospital.id,
      name: DEMO.hospital.name,
      slug: DEMO.hospital.slug,
    });
    await tx.insert(schema.hospital).values({
      id: DEMO.hospital.id,
      status: 'verified',
      verifiedAt: new Date(),
    });

    await tx.insert(schema.user).values(
      DEMO.accounts.map((account) => ({
        id: account.id,
        name: account.name,
        email: account.email,
        emailVerified: true,
        role: account.role,
        hospitalId: account.hospitalScoped ? DEMO.hospital.id : null,
      })),
    );

    await tx.insert(schema.account).values(
      DEMO.accounts.map((account) => ({
        id: account.accountId,
        accountId: account.id,
        providerId: 'credential',
        userId: account.id,
        password: passwordHash,
      })),
    );

    await tx.insert(schema.systemSetting).values({
      key: 'super_admin_bootstrapped',
      value: superAdmin.id,
    });
  });

  const hospitals = await db
    .select({ id: schema.hospital.id, name: schema.organization.name })
    .from(schema.hospital)
    .innerJoin(
      schema.organization,
      eq(schema.hospital.id, schema.organization.id),
    )
    .where(eq(schema.hospital.status, 'verified'));

  if (
    hospitals.length !== 1 ||
    hospitals[0]?.id !== DEMO.hospital.id ||
    hospitals[0]?.name !== DEMO.hospital.name
  ) {
    fail(
      'Seeding failed: the demo hospital is not visible to the sign-up picker. The database was reset and migrated, but the demo data is incomplete. Run this command again.',
    );
  }

  const seededUsers = await db
    .select()
    .from(schema.user)
    .where(
      inArray(
        schema.user.id,
        DEMO.accounts.map((account) => account.id),
      ),
    );

  const usersById = new Map(seededUsers.map((row) => [row.id, row]));

  for (const expected of DEMO.accounts) {
    const row = usersById.get(expected.id);
    const expectedHospitalId = expected.hospitalScoped
      ? DEMO.hospital.id
      : null;

    if (
      !row ||
      !row.emailVerified ||
      row.role !== expected.role ||
      row.hospitalId !== expectedHospitalId
    ) {
      fail(
        `Seeding failed: demo ${expected.role} record (${expected.email}) is not sign-in ready. The database was reset and migrated, but the demo data is incomplete. Run this command again.`,
      );
    }
  }

  const [bootstrapSetting] = await db
    .select()
    .from(schema.systemSetting)
    .where(eq(schema.systemSetting.key, 'super_admin_bootstrapped'))
    .limit(1);

  if (!bootstrapSetting || bootstrapSetting.value !== superAdmin.id) {
    fail(
      'Seeding failed: the super_admin_bootstrapped guard row was not recorded. Run this command again.',
    );
  }

  const passwordOk = await context.password.verify({
    password: DEMO.password,
    hash: passwordHash,
  });

  if (!passwordOk) {
    fail(
      'Seeding failed: the demo password could not be verified against its stored hash. The database was reset and migrated, but the demo data is incomplete. Run this command again.',
    );
  }

  await closeDatabase(3);
}
