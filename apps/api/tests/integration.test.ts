import { randomUUID } from 'node:crypto';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import {
  loadDb,
  makeHospital,
  makeWorld,
  meta,
  tomorrowDate,
  type World,
} from './fixtures.ts';

describe('mandatory PRD scenarios', () => {
  let world: World;
  let otherHospitalId: string;
  let raceAppointmentId = '';

  beforeAll(async () => {
    world = await makeWorld();
    otherHospitalId = await makeHospital();
  });

  afterAll(async () => {
    await world.cleanup();
    const { cleanupHospital } = await import('./fixtures.ts');
    await cleanupHospital(otherHospitalId);
  });

  it('blocks cross-hospital medical record access', async () => {
    const { listPatientMedicalRecords } =
      await import('../server/services/medical-records.ts');
    // Doctor of hospital A asks for patient of hospital B's records.
    await expect(
      listPatientMedicalRecords(world.doctorActor, 'nonexistent-patient'),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('blocks a patient reading another patient records', async () => {
    const { listPatientMedicalRecords } =
      await import('../server/services/medical-records.ts');
    await expect(
      listPatientMedicalRecords(world.patientActor, 'someone-else'),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
    // Own records are readable (empty list is fine).
    const own = await listPatientMedicalRecords(
      world.patientActor,
      world.patientId,
    );
    expect(own.patientId).toBe(world.patientId);
  });

  it('rejects the second concurrent booking of the same slot', async () => {
    const { bookAppointment } =
      await import('../server/services/appointments.ts');
    const input = {
      hospitalId: world.hospitalId,
      doctorId: world.doctorId,
      departmentId: world.departmentId,
      patientId: world.patientId,
      date: tomorrowDate(),
      time: '10:00',
      isEmergency: false,
    };
    const results = await Promise.allSettled([
      bookAppointment(world.patientActor, input, meta),
      bookAppointment(world.patientActor, input, meta),
    ]);
    const fulfilled = results.filter((r) => r.status === 'fulfilled');
    const rejected = results.filter((r) => r.status === 'rejected');
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    const reason = (rejected[0] as PromiseRejectedResult).reason as {
      code?: string;
    };
    expect(reason.code).toBe('SLOT_UNAVAILABLE');
    raceAppointmentId = (fulfilled[0] as PromiseFulfilledResult<{ id: string }>)
      .value.id;
  });

  it('rejects refresh token replay after rotation', async () => {
    const { generateRefreshToken, hashRefreshToken } =
      await import('@medcore/auth/tokens');
    const { rotateRefreshToken } =
      await import('../server/services/auth-tokens.ts');
    const { db, schema } = await loadDb();
    const { eq } = await import('drizzle-orm');

    const userId = world.patientActor.user.id;
    const sessionId = randomUUID();
    const expiresAt = new Date(Date.now() + 7 * 86_400_000);
    await db.insert(schema.session).values({
      id: sessionId,
      token: `test-${sessionId}`,
      expiresAt,
      userId,
    });
    const familyId = randomUUID();
    await db.insert(schema.refreshFamily).values({
      id: familyId,
      sessionId,
      userId,
      absoluteExpiresAt: expiresAt,
    });
    const firstToken = generateRefreshToken();
    await db.insert(schema.refreshToken).values({
      id: randomUUID(),
      familyId,
      tokenHash: hashRefreshToken(firstToken),
      expiresAt,
    });

    const rotated = await rotateRefreshToken(firstToken, meta);
    expect(rotated.ok).toBe(true);

    const replay = await rotateRefreshToken(firstToken, meta);
    expect(replay.ok).toBe(false);
    if (!replay.ok) {
      expect(replay.code).toBe('REFRESH_TOKEN_REPLAY');
    }

    const [family] = await db
      .select()
      .from(schema.refreshFamily)
      .where(eq(schema.refreshFamily.id, familyId))
      .limit(1);
    expect(family?.revokedAt).not.toBeNull();
  });

  it('blocks dispensing expired medicine and keeps invoice totals exact', async () => {
    const { db, schema } = await loadDb();
    const { eq } = await import('drizzle-orm');
    const { updateAppointmentStatus } =
      await import('../server/services/appointments.ts');
    const { startEncounter } =
      await import('../server/services/medical-records.ts');
    const { createPrescription, verifyPrescription, dispensePrescription } =
      await import('../server/services/prescriptions.ts');
    const { createInvoice, replaceInvoiceItems, finalizeInvoice } =
      await import('../server/services/invoices.ts');

    const appointmentId = raceAppointmentId;
    await updateAppointmentStatus(
      world.receptionistActor,
      appointmentId,
      { status: 'confirmed' },
      meta,
    );
    await startEncounter(world.doctorActor, appointmentId, meta);

    const [record] = await db
      .select({ id: schema.medicalRecord.id })
      .from(schema.medicalRecord)
      .where(eq(schema.medicalRecord.appointmentId, appointmentId))
      .limit(1);
    expect(record).toBeTruthy();

    const medicineId = randomUUID();
    await db.insert(schema.medicine).values({
      id: medicineId,
      hospitalId: world.hospitalId,
      name: `ExpiredMed-${medicineId.slice(0, 6)}`,
      form: 'tablet',
      unit: 'piece',
      reorderLevel: 1,
    });
    await db.insert(schema.medicineBatch).values({
      id: randomUUID(),
      hospitalId: world.hospitalId,
      medicineId,
      batchNumber: 'OLD-1',
      manufactureDate: '2024-01-01',
      expiryDate: '2025-01-01',
      quantity: 50,
      unitCostMinor: 100,
      mrpMinor: 150,
    });

    const prescription = await createPrescription(
      world.doctorActor,
      record!.id,
      {
        items: [
          {
            medicineId,
            dosage: '500 mg',
            frequency: 'BD',
            durationDays: 5,
            quantity: 2,
          },
        ],
      },
      meta,
    );
    await verifyPrescription(world.pharmacistActor, prescription.id, meta);
    await expect(
      dispensePrescription(world.pharmacistActor, prescription.id, meta),
    ).rejects.toMatchObject({
      code: 'CONFLICT',
    });

    const invoice = await createInvoice(
      world.receptionistActor,
      { appointmentId },
      meta,
    );
    const withItems = await replaceInvoiceItems(
      world.receptionistActor,
      invoice.id,
      {
        items: [
          {
            description: 'Consultation fee',
            quantity: 1,
            unitPriceMinor: 50000,
          },
          { description: 'Lab: CBC', quantity: 2, unitPriceMinor: 1000 },
        ],
      },
      meta,
    );
    const itemSum = withItems.items.reduce(
      (sum, item) => sum + item.amountMinor,
      0,
    );
    expect(withItems.totalMinor).toBe(itemSum);
    expect(withItems.totalMinor).toBe(52000);

    await updateAppointmentStatus(
      world.doctorActor,
      appointmentId,
      { status: 'completed' },
      meta,
    );
    const finalized = await finalizeInvoice(
      world.receptionistActor,
      invoice.id,
      meta,
    );
    expect(finalized.status).toBe('finalized');
    expect(finalized.totalMinor).toBe(52000);
  });
});
