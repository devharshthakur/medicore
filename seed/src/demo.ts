import { eq, inArray } from 'drizzle-orm';

import { auth } from '@medcore/auth/server';
import { closeDatabase, db, schema } from '@medcore/db';

import { DEMO } from './demo-data.ts';
import { fail } from './process.ts';

function appointmentTimes(
  offsetDays: number,
  startTime: string,
  durationMinutes: number,
): { startsAt: Date; endsAt: Date } {
  const [hours = 0, minutes = 0] = startTime.split(':').map(Number);
  const startsAt = new Date();
  startsAt.setUTCDate(startsAt.getUTCDate() + offsetDays);
  startsAt.setUTCHours(hours, minutes, 0, 0);

  return {
    startsAt,
    endsAt: new Date(startsAt.getTime() + durationMinutes * 60_000),
  };
}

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
      timeZone: 'Asia/Kolkata',
      status: 'verified',
      verifiedAt: new Date(),
    });
    await tx.insert(schema.address).values([
      {
        ...DEMO.hospital.address,
        hospitalId: DEMO.hospital.id,
      },
      {
        ...DEMO.patientProfile.address,
        hospitalId: DEMO.hospital.id,
      },
    ]);
    await tx
      .update(schema.hospital)
      .set({ addressId: DEMO.hospital.address.id })
      .where(eq(schema.hospital.id, DEMO.hospital.id));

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

    await tx.insert(schema.department).values(
      DEMO.departments.map((dept) => ({
        id: dept.id,
        hospitalId: DEMO.hospital.id,
        name: dept.name,
        code: dept.code,
        description: dept.description,
        isActive: dept.isActive,
      })),
    );

    await tx.insert(schema.doctor).values({
      id: DEMO.doctorProfile.id,
      userId: DEMO.doctorProfile.userId,
      hospitalId: DEMO.hospital.id,
      specialisation: DEMO.doctorProfile.specialisation,
      licenseNumber: DEMO.doctorProfile.licenseNumber,
      qualification: DEMO.doctorProfile.qualification,
      experienceYears: DEMO.doctorProfile.experienceYears,
      consultationFeeCents: DEMO.doctorProfile.consultationFeeCents,
      phone: DEMO.doctorProfile.phone,
      bio: DEMO.doctorProfile.bio,
    });

    await tx.insert(schema.doctorDepartment).values(
      DEMO.doctorProfile.departments.map((link) => ({
        doctorId: DEMO.doctorProfile.id,
        departmentId: link.departmentId,
        hospitalId: DEMO.hospital.id,
        isPrimary: link.isPrimary,
      })),
    );

    await tx.insert(schema.doctorAvailability).values(
      DEMO.doctorProfile.availability.map((rule) => ({
        id: rule.id,
        hospitalId: DEMO.hospital.id,
        doctorId: DEMO.doctorProfile.id,
        departmentId: rule.departmentId,
        dayOfWeek: rule.dayOfWeek,
        startTime: rule.startTime,
        endTime: rule.endTime,
        slotDurationMinutes: rule.slotDurationMinutes,
        isActive: rule.isActive,
      })),
    );

    await tx.insert(schema.patient).values({
      id: DEMO.patientProfile.id,
      userId: DEMO.patientProfile.userId,
      hospitalId: DEMO.hospital.id,
      mrn: DEMO.patientProfile.mrn,
      dateOfBirth: DEMO.patientProfile.dateOfBirth,
      gender: DEMO.patientProfile.gender,
      bloodGroup: DEMO.patientProfile.bloodGroup,
      phone: DEMO.patientProfile.phone,
      emergencyContactName: DEMO.patientProfile.emergencyContactName,
      emergencyContactPhone: DEMO.patientProfile.emergencyContactPhone,
      emergencyContactRelation: DEMO.patientProfile.emergencyContactRelation,
      addressId: DEMO.patientProfile.address.id,
    });

    await tx.insert(schema.appointment).values(
      DEMO.appointments.map((appointment) => ({
        id: appointment.id,
        hospitalId: DEMO.hospital.id,
        patientId: DEMO.patientProfile.id,
        doctorId: DEMO.doctorProfile.id,
        departmentId: appointment.departmentId,
        ...appointmentTimes(
          appointment.offsetDays,
          appointment.startTime,
          appointment.durationMinutes,
        ),
        status: appointment.status,
      })),
    );

    await tx.insert(schema.medicalRecord).values(
      DEMO.medicalRecords.map((record) => ({
        id: record.id,
        hospitalId: DEMO.hospital.id,
        appointmentId: record.appointmentId,
        patientId: DEMO.patientProfile.id,
        doctorId: DEMO.doctorProfile.id,
      })),
    );

    await tx.insert(schema.systemSetting).values([
      { key: 'super_admin_bootstrapped', value: superAdmin.id },
      { key: 'demo_seed', value: '1' },
    ]);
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
      'Seeding failed: the demo hospital is not visible to the sign-up picker. The database is not in a usable demo state. Run this command again.',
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
        `Seeding failed: demo ${expected.role} record (${expected.email}) is not sign-in ready. The database is not in a usable demo state. Run this command again.`,
      );
    }
  }

  const settings = await db
    .select()
    .from(schema.systemSetting)
    .where(
      inArray(schema.systemSetting.key, [
        'super_admin_bootstrapped',
        'demo_seed',
      ]),
    );
  const settingsByKey = new Map(settings.map((row) => [row.key, row.value]));

  if (settingsByKey.get('super_admin_bootstrapped') !== superAdmin.id) {
    fail(
      'Seeding failed: the super_admin_bootstrapped guard row was not recorded. Run this command again.',
    );
  }

  if (!settingsByKey.get('demo_seed')) {
    fail(
      'Seeding failed: the demo_seed marker was not recorded. Run this command again.',
    );
  }

  const passwordOk = await context.password.verify({
    password: DEMO.password,
    hash: passwordHash,
  });

  if (!passwordOk) {
    fail(
      'Seeding failed: the demo password could not be verified against its stored hash. The database is not in a usable demo state. Run this command again.',
    );
  }

  const [
    seededDepartments,
    seededDoctors,
    seededPatients,
    seededAppointments,
    seededRecords,
  ] = await Promise.all([
    db
      .select({ id: schema.department.id })
      .from(schema.department)
      .where(eq(schema.department.hospitalId, DEMO.hospital.id)),
    db
      .select({ id: schema.doctor.id })
      .from(schema.doctor)
      .where(eq(schema.doctor.id, DEMO.doctorProfile.id)),
    db
      .select({ id: schema.patient.id })
      .from(schema.patient)
      .where(eq(schema.patient.id, DEMO.patientProfile.id)),
    db
      .select({ id: schema.appointment.id })
      .from(schema.appointment)
      .where(eq(schema.appointment.hospitalId, DEMO.hospital.id)),
    db
      .select({ id: schema.medicalRecord.id })
      .from(schema.medicalRecord)
      .where(eq(schema.medicalRecord.hospitalId, DEMO.hospital.id)),
  ]);

  if (
    seededDepartments.length !== DEMO.departments.length ||
    seededDoctors.length !== 1 ||
    seededPatients.length !== 1 ||
    seededAppointments.length !== DEMO.appointments.length ||
    seededRecords.length !== DEMO.medicalRecords.length
  ) {
    fail(
      'Seeding failed: demo clinical master data (departments, doctor, patient, appointments, or medical records) is incomplete. Run this command again.',
    );
  }

  await closeDatabase(3);
}
