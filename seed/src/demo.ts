import { createCipheriv, randomBytes } from 'node:crypto';

import { eq, inArray } from 'drizzle-orm';

import { auth } from '@medcore/auth/server';
import { closeDatabase, db, schema, type PatientGender } from '@medcore/db';

import { DEMO } from './demo-data.ts';
import {
  ageOn,
  buildAppointments,
  buildClinical,
  buildGeneratedDoctors,
  buildGeneratedPatients,
  chance,
  createRng,
  intBetween,
  pick,
  type ClinicalSeed,
  type ScenarioKey,
} from './demo-generator.ts';
import { fail } from './process.ts';

// startTime is a UTC wall time; fixture values are converted from IST
// clinic hours (IST = UTC+5:30), e.g. '03:30' is 09:00 IST.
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

    // --- Expanded demo state: second hospital, realistic people and
    // appointments, clinical records, and new-module demo data. ---

    // Encryption format must match apps/api/server/utils/note-crypto.ts so
    // the API can decrypt seeded notes and sensitive clinical fields.
    const encryptDemoText = (plaintext: string): string => {
      const configured = process.env.EMR_ENCRYPTION_KEY;
      const key = configured
        ? Buffer.from(configured, 'base64')
        : Buffer.alloc(0);
      if (!configured || key.length !== 32) {
        fail(
          'Seeding failed: EMR_ENCRYPTION_KEY is not set or is not a 32-byte base64 key, so clinical demo notes cannot be encrypted in the format the API expects.',
        );
      }
      const iv = randomBytes(12);
      const cipher = createCipheriv('aes-256-gcm', key, iv);
      const ciphertext = Buffer.concat([
        cipher.update(plaintext, 'utf8'),
        cipher.final(),
      ]);
      return [
        'v1',
        iv.toString('base64url'),
        cipher.getAuthTag().toString('base64url'),
        ciphertext.toString('base64url'),
      ].join('.');
    };

    const rng = createRng(20261215);
    const seedNow = new Date();

    await tx.insert(schema.organization).values({
      id: DEMO.secondHospital.id,
      name: DEMO.secondHospital.name,
      slug: DEMO.secondHospital.slug,
    });
    await tx.insert(schema.hospital).values({
      id: DEMO.secondHospital.id,
      timeZone: 'Asia/Kolkata',
      status: 'verified',
      verifiedAt: new Date(),
    });
    await tx.insert(schema.address).values({
      ...DEMO.secondHospital.address,
      hospitalId: DEMO.secondHospital.id,
    });
    await tx
      .update(schema.hospital)
      .set({ addressId: DEMO.secondHospital.address.id })
      .where(eq(schema.hospital.id, DEMO.secondHospital.id));
    await tx.insert(schema.department).values(
      DEMO.secondHospital.departments.map((dept) => ({
        id: dept.id,
        hospitalId: DEMO.secondHospital.id,
        name: dept.name,
        code: dept.code,
        isActive: true,
      })),
    );

    const genDoctors = buildGeneratedDoctors(
      rng,
      DEMO.hospital.id,
      DEMO.secondHospital.id,
      {
        cardiology: 'demo-dept-cardiology',
        general: 'demo-dept-general-medicine',
        pediatrics: 'demo-dept-pediatrics',
      },
      {
        general: 'demo2-dept-general',
        pediatrics: 'demo2-dept-pediatrics',
      },
    );
    const genPatients = buildGeneratedPatients(
      rng,
      seedNow,
      DEMO.hospital.id,
      DEMO.secondHospital.id,
    );

    await tx.insert(schema.user).values([
      ...genDoctors.map((doctor) => ({
        id: doctor.userId,
        name: doctor.name,
        email: doctor.email,
        emailVerified: true,
        role: 'doctor' as const,
        hospitalId: doctor.hospitalId,
      })),
      ...genPatients.map((patient) => ({
        id: patient.userId,
        name: patient.name,
        email: patient.email,
        emailVerified: true,
        role: 'patient' as const,
        hospitalId: patient.hospitalId,
      })),
    ]);
    await tx.insert(schema.account).values([
      ...genDoctors.map((doctor) => ({
        id: `${doctor.userId}-account`,
        accountId: doctor.userId,
        providerId: 'credential',
        userId: doctor.userId,
        password: passwordHash,
      })),
      ...genPatients.map((patient) => ({
        id: `${patient.userId}-account`,
        accountId: patient.userId,
        providerId: 'credential',
        userId: patient.userId,
        password: passwordHash,
      })),
    ]);

    for (const doctor of genDoctors) {
      const n = doctor.userId.replace('demo-gen-doctor-', '');
      await tx.insert(schema.doctor).values({
        id: doctor.profileId,
        userId: doctor.userId,
        hospitalId: doctor.hospitalId,
        specialisation: doctor.specialisation,
        licenseNumber: doctor.licenseNumber,
        qualification: doctor.qualification,
        experienceYears: doctor.experienceYears,
        consultationFeeCents: doctor.consultationFeeCents,
        phone: doctor.phone,
        bio: doctor.bio,
      });
      await tx.insert(schema.doctorDepartment).values({
        doctorId: doctor.profileId,
        departmentId: doctor.departmentId,
        hospitalId: doctor.hospitalId,
        isPrimary: true,
      });
      await tx.insert(schema.doctorAvailability).values(
        doctor.availability.map((rule, index) => ({
          id: `demo-gen-avail-${n}-${index}`,
          hospitalId: doctor.hospitalId,
          doctorId: doctor.profileId,
          departmentId: doctor.departmentId,
          dayOfWeek: rule.dayOfWeek,
          startTime: rule.startTime,
          endTime: rule.endTime,
          slotDurationMinutes: rule.slotDurationMinutes,
          isActive: true,
        })),
      );
    }

    await tx.insert(schema.address).values(
      genPatients.map((patient) => ({
        id: patient.addressId,
        hospitalId: patient.hospitalId,
        ...patient.address,
      })),
    );
    await tx.insert(schema.patient).values(
      genPatients.map((patient) => ({
        id: patient.profileId,
        userId: patient.userId,
        hospitalId: patient.hospitalId,
        mrn: patient.mrn,
        dateOfBirth: patient.dateOfBirth,
        gender: patient.gender,
        bloodGroup: patient.bloodGroup,
        phone: patient.phone,
        emergencyContactName: patient.emergencyContactName,
        emergencyContactPhone: patient.emergencyContactPhone,
        emergencyContactRelation: patient.emergencyContactRelation,
        addressId: patient.addressId,
      })),
    );

    interface DoctorRef {
      profileId: string;
      userId: string;
      hospitalId: string;
      departmentId: string;
      slotDurationMinutes: number;
      feeMinor: number;
    }
    const allDoctors: DoctorRef[] = [
      {
        profileId: DEMO.doctorProfile.id,
        userId: DEMO.doctorProfile.userId,
        hospitalId: DEMO.hospital.id,
        departmentId: 'demo-dept-cardiology',
        slotDurationMinutes: 30,
        feeMinor: DEMO.doctorProfile.consultationFeeCents,
      },
      ...genDoctors.map((doctor) => ({
        profileId: doctor.profileId,
        userId: doctor.userId,
        hospitalId: doctor.hospitalId,
        departmentId: doctor.departmentId,
        slotDurationMinutes: doctor.slotDurationMinutes,
        feeMinor: doctor.consultationFeeCents,
      })),
    ];
    const doctorByProfile = new Map(allDoctors.map((d) => [d.profileId, d]));
    const departmentNameById = new Map<string, string>([
      ...DEMO.departments.map((d) => [d.id, d.name] as const),
      ...DEMO.secondHospital.departments.map((d) => [d.id, d.name] as const),
    ]);

    interface PatientRef {
      key: string;
      profileId: string;
      userId: string;
      hospitalId: string;
      dateOfBirth: string;
      gender: PatientGender;
      ageYears: number;
    }
    const allPatients: PatientRef[] = [
      {
        key: 'primary',
        profileId: DEMO.patientProfile.id,
        userId: DEMO.patientProfile.userId,
        hospitalId: DEMO.hospital.id,
        dateOfBirth: DEMO.patientProfile.dateOfBirth,
        gender: DEMO.patientProfile.gender,
        ageYears: ageOn(DEMO.patientProfile.dateOfBirth, seedNow),
      },
      ...genPatients.map((patient, i) => ({
        key: `p${i + 2}`,
        profileId: patient.profileId,
        userId: patient.userId,
        hospitalId: patient.hospitalId,
        dateOfBirth: patient.dateOfBirth,
        gender: patient.gender,
        ageYears: patient.ageYears,
      })),
    ];
    const patientByProfile = new Map(allPatients.map((p) => [p.profileId, p]));

    const appointmentRows = buildAppointments(
      rng,
      seedNow,
      allPatients.map((p) => ({
        key: p.key,
        profileId: p.profileId,
        hospitalId: p.hospitalId,
      })),
      allDoctors.map((d) => ({
        profileId: d.profileId,
        hospitalId: d.hospitalId,
        departmentId: d.departmentId,
        slotDurationMinutes: d.slotDurationMinutes,
      })),
    );
    if (appointmentRows.length > 0) {
      await tx.insert(schema.appointment).values(appointmentRows);
    }

    // Clinical records for completed visits, plus the demo doctor's
    // in-progress encounter today (left blank for live editing in the UI).
    interface SeededRecord {
      id: string;
      appointmentId: string;
      startsAt: Date;
      endsAt: Date;
      hospitalId: string;
      patientId: string;
      doctorId: string;
      clinical: ClinicalSeed | null;
    }
    const seededRecords: SeededRecord[] = [];
    const recordInsertRows: Array<typeof schema.medicalRecord.$inferInsert> =
      [];
    const noteRows: Array<typeof schema.medicalRecordEntry.$inferInsert> = [];
    let recordSeq = 0;

    const addRecord = (input: {
      appointmentId: string;
      startsAt: Date;
      endsAt: Date;
      hospitalId: string;
      patientId: string;
      doctorId: string;
      withClinical: boolean;
    }) => {
      recordSeq += 1;
      const id = `demo-record-${recordSeq}`;
      const patient = patientByProfile.get(input.patientId)!;
      const departmentName = departmentNameById.get(
        appointmentRows.find((a) => a.id === input.appointmentId)
          ?.departmentId ?? '',
      );
      const clinical = input.withClinical
        ? buildClinical(
            rng,
            patient,
            departmentName ?? 'General Medicine',
            input.startsAt,
          )
        : null;
      const updatedAt = new Date(input.endsAt.getTime() + 20 * 60_000);
      seededRecords.push({ id, ...input, clinical });
      recordInsertRows.push({
        id,
        hospitalId: input.hospitalId,
        appointmentId: input.appointmentId,
        patientId: input.patientId,
        doctorId: input.doctorId,
        chiefComplaint: clinical?.chiefComplaint ?? null,
        systolicBp: clinical?.systolicBp ?? null,
        diastolicBp: clinical?.diastolicBp ?? null,
        pulse: clinical?.pulse ?? null,
        temperatureC: clinical?.temperatureC ?? null,
        spo2: clinical?.spo2 ?? null,
        heightCm: clinical?.heightCm ?? null,
        weightKg: clinical?.weightKg ?? null,
        bmi: clinical?.bmi ?? null,
        diagnosisCode: clinical?.diagnosisCode ?? null,
        clinicalCiphertext: clinical
          ? encryptDemoText(JSON.stringify(clinical.sensitive))
          : null,
        clinicalUpdatedById: clinical
          ? doctorByProfile.get(input.doctorId)!.userId
          : null,
        clinicalUpdatedAt: clinical ? updatedAt : null,
        createdAt: new Date(input.endsAt.getTime() + 10 * 60_000),
      });
      if (clinical?.note) {
        noteRows.push({
          id: `demo-note-${id}`,
          hospitalId: input.hospitalId,
          recordId: id,
          authorId: doctorByProfile.get(input.doctorId)!.userId,
          contentCiphertext: encryptDemoText(clinical.note),
          createdAt: new Date(updatedAt.getTime() + 5 * 60_000),
        });
      }
    };

    for (const appointment of appointmentRows) {
      if (appointment.status !== 'completed') continue;
      addRecord({
        appointmentId: appointment.id,
        startsAt: appointment.startsAt,
        endsAt: appointment.endsAt,
        hospitalId: appointment.hospitalId,
        patientId: appointment.patientId,
        doctorId: appointment.doctorId,
        withClinical: chance(rng, 0.92),
      });
    }

    // Backfill the primary demo patient's past record and add today's
    // in-progress record so the clinical editor is reachable on fresh seed.
    {
      const pastTimes = appointmentTimes(-3, '03:30', 30);
      const primary = patientByProfile.get(DEMO.patientProfile.id)!;
      const clinical = buildClinical(
        rng,
        primary,
        'Cardiology',
        pastTimes.startsAt,
      );
      const updatedAt = new Date(pastTimes.endsAt.getTime() + 20 * 60_000);
      await tx
        .update(schema.medicalRecord)
        .set({
          chiefComplaint: clinical.chiefComplaint,
          systolicBp: clinical.systolicBp,
          diastolicBp: clinical.diastolicBp,
          pulse: clinical.pulse,
          temperatureC: clinical.temperatureC,
          spo2: clinical.spo2,
          heightCm: clinical.heightCm,
          weightKg: clinical.weightKg,
          bmi: clinical.bmi,
          diagnosisCode: clinical.diagnosisCode,
          clinicalCiphertext: encryptDemoText(
            JSON.stringify(clinical.sensitive),
          ),
          clinicalUpdatedById: DEMO.doctorProfile.userId,
          clinicalUpdatedAt: updatedAt,
        })
        .where(eq(schema.medicalRecord.id, 'demo-medical-record-past'));
      seededRecords.push({
        id: 'demo-medical-record-past',
        appointmentId: 'demo-appointment-past',
        startsAt: pastTimes.startsAt,
        endsAt: pastTimes.endsAt,
        hospitalId: DEMO.hospital.id,
        patientId: DEMO.patientProfile.id,
        doctorId: DEMO.doctorProfile.id,
        clinical,
      });
      if (clinical.note) {
        noteRows.push({
          id: 'demo-note-primary-past',
          hospitalId: DEMO.hospital.id,
          recordId: 'demo-medical-record-past',
          authorId: DEMO.doctorProfile.userId,
          contentCiphertext: encryptDemoText(clinical.note),
          createdAt: new Date(updatedAt.getTime() + 5 * 60_000),
        });
      }
      const todayTimes = appointmentTimes(0, '04:30', 30);
      const todayRecordId = 'demo-medical-record-today';
      seededRecords.push({
        id: todayRecordId,
        appointmentId: 'demo-appointment-confirmed',
        startsAt: todayTimes.startsAt,
        endsAt: todayTimes.endsAt,
        hospitalId: DEMO.hospital.id,
        patientId: DEMO.patientProfile.id,
        doctorId: DEMO.doctorProfile.id,
        clinical: null,
      });
      recordInsertRows.push({
        id: todayRecordId,
        hospitalId: DEMO.hospital.id,
        appointmentId: 'demo-appointment-confirmed',
        patientId: DEMO.patientProfile.id,
        doctorId: DEMO.doctorProfile.id,
        createdAt: new Date(todayTimes.startsAt.getTime() + 5 * 60_000),
      });
    }

    if (recordInsertRows.length > 0) {
      await tx.insert(schema.medicalRecord).values(recordInsertRows);
    }
    if (noteRows.length > 0) {
      await tx.insert(schema.medicalRecordEntry).values(noteRows);
    }

    // Pharmacy, lab catalogue, and rooms for the primary hospital.
    for (const medicine of DEMO.medicines) {
      await tx.insert(schema.medicine).values({
        id: medicine.id,
        hospitalId: DEMO.hospital.id,
        name: medicine.name,
        genericName: medicine.genericName,
        form: medicine.form,
        unit: medicine.unit,
        reorderLevel: medicine.reorderLevel,
      });
      await tx.insert(schema.medicineBatch).values(
        medicine.batches.map((batch) => ({
          ...batch,
          hospitalId: DEMO.hospital.id,
          medicineId: medicine.id,
        })),
      );
    }

    await tx.insert(schema.labTest).values(
      DEMO.labTests.map((test) => ({
        ...test,
        hospitalId: DEMO.hospital.id,
      })),
    );

    for (const room of DEMO.rooms) {
      await tx.insert(schema.hospitalRoom).values({
        id: room.id,
        hospitalId: DEMO.hospital.id,
        name: room.name,
        roomType: room.roomType,
        dailyRateMinor: room.dailyRateMinor,
      });
      await tx.insert(schema.hospitalBed).values(
        room.beds.map((bed) => ({
          id: bed.id,
          hospitalId: DEMO.hospital.id,
          roomId: room.id,
          label: bed.label,
        })),
      );
    }

    const admittedPatient =
      genPatients.find(
        (p) => p.hospitalId === DEMO.hospital.id && p.ageYears >= 65,
      ) ?? genPatients[0]!;
    await tx.insert(schema.bedAssignment).values({
      id: 'demo-bed-assignment-1',
      hospitalId: DEMO.hospital.id,
      bedId: 'demo-bed-a1',
      patientId: admittedPatient.profileId,
      admittedById: 'demo-nurse',
      admittedAt: new Date(Date.now() - 2 * 86_400_000),
    });
    await tx
      .update(schema.hospitalBed)
      .set({ status: 'occupied' })
      .where(eq(schema.hospitalBed.id, 'demo-bed-a1'));

    // Prescriptions and lab orders hang off completed records at the
    // primary hospital (the only site with pharmacy/lab catalogues).
    const PHARMACIST_ID = 'demo-pharmacist';
    const LAB_TECH_ID = 'demo-lab-technician';
    const ACCOUNTANT_ID = 'demo-accountant';
    const ADMIN_ID = 'demo-hospital-admin';

    interface RxItemSeed {
      key: string;
      dosage: string;
      frequency: string;
      durationDays: number;
      quantity: number;
      instructions: string | null;
      unitCostMinor: number;
    }
    const medicineByKey = new Map<string, (typeof DEMO.medicines)[number]>();
    for (const medicine of DEMO.medicines)
      medicineByKey.set(medicine.id, medicine);

    function prescriptionItemsFor(
      clinical: ClinicalSeed,
      ageYears: number,
    ): RxItemSeed[] {
      const allergyText = clinical.sensitive.allergies.join(' ').toLowerCase();
      const penicillinAllergy = allergyText.includes('penicillin');
      const nsaidAllergy = allergyText.includes('nsaid');
      const child = ageYears < 12;
      const paracetamol: RxItemSeed = child
        ? {
            key: 'demo-med-paracetamol-syrup',
            dosage: '5 ml',
            frequency: 'TDS',
            durationDays: 3,
            quantity: 1,
            instructions: 'After food',
            unitCostMinor: 3200,
          }
        : {
            key: 'demo-med-paracetamol',
            dosage: '1 tablet (500 mg)',
            frequency: clinical.scenario === 'fever' ? 'SOS' : 'TDS',
            durationDays: 3,
            quantity: clinical.scenario === 'fever' ? 6 : 9,
            instructions: 'After food',
            unitCostMinor: 120,
          };
      switch (clinical.scenario) {
        case 'urti':
        case 'fever': {
          const items = [paracetamol];
          if (
            !child &&
            !penicillinAllergy &&
            clinical.scenario === 'urti' &&
            chance(rng, 0.4)
          ) {
            items.push({
              key: 'demo-med-amoxicillin',
              dosage: '250 mg',
              frequency: 'BD',
              durationDays: 5,
              quantity: 10,
              instructions: 'After food',
              unitCostMinor: 450,
            });
          }
          return items;
        }
        case 'hypertension':
          return [
            {
              key: 'demo-med-amlodipine',
              dosage: '5 mg',
              frequency: 'OD',
              durationDays: 30,
              quantity: 30,
              instructions: 'Morning, same time daily',
              unitCostMinor: 210,
            },
          ];
        case 'diabetes':
          return [
            {
              key: 'demo-med-metformin',
              dosage: '500 mg',
              frequency: 'BD',
              durationDays: 30,
              quantity: 60,
              instructions: 'After food',
              unitCostMinor: 150,
            },
          ];
        case 'gastroenteritis':
          return [
            {
              key: 'demo-med-ors',
              dosage: '1 sachet in 200 ml water',
              frequency: 'SOS',
              durationDays: 3,
              quantity: 6,
              instructions: 'After each loose stool',
              unitCostMinor: 900,
            },
          ];
        case 'back_pain':
          return nsaidAllergy
            ? []
            : [
                {
                  key: 'demo-med-ibuprofen',
                  dosage: '400 mg',
                  frequency: 'TDS',
                  durationDays: 5,
                  quantity: 10,
                  instructions: 'After food',
                  unitCostMinor: 180,
                },
              ];
        case 'urticaria':
          return [
            {
              key: 'demo-med-cetirizine',
              dosage: child ? '5 mg (half tablet)' : '10 mg',
              frequency: 'OD',
              durationDays: 5,
              quantity: 5,
              instructions: 'At night',
              unitCostMinor: 80,
            },
          ];
        case 'cardiac_review':
          return clinical.systolicBp >= 140
            ? [
                {
                  key: 'demo-med-amlodipine',
                  dosage: '5 mg',
                  frequency: 'OD',
                  durationDays: 30,
                  quantity: 30,
                  instructions: 'Morning, same time daily',
                  unitCostMinor: 210,
                },
              ]
            : [];
        default:
          return [];
      }
    }

    interface SeededPrescriptionItem {
      id: string;
      medicineName: string;
      quantity: number;
      unitCostMinor: number;
    }
    const prescriptionRows: Array<typeof schema.prescription.$inferInsert> = [];
    const prescriptionItemRows: Array<
      typeof schema.prescriptionItem.$inferInsert
    > = [];
    const allocationRows: Array<
      typeof schema.dispensingAllocation.$inferInsert
    > = [];
    const dispensedItemsByAppointment = new Map<
      string,
      SeededPrescriptionItem[]
    >();
    const prescriptionEvents: Array<{
      at: Date;
      actorId: string;
      action: string;
      entityType: string;
      entityId: string;
      hospitalId: string;
    }> = [];
    let rxSeq = 0;

    for (const record of seededRecords) {
      if (!record.clinical || record.hospitalId !== DEMO.hospital.id) continue;
      if (record.id === 'demo-medical-record-today') continue;
      const patient = patientByProfile.get(record.patientId)!;
      const items = prescriptionItemsFor(record.clinical, patient.ageYears);
      if (!items.length || !chance(rng, 0.65)) continue;
      rxSeq += 1;
      const rxId = `demo-rx-${rxSeq}`;
      const ageDays =
        (seedNow.getTime() - record.endsAt.getTime()) / 86_400_000;
      const status =
        ageDays > 3
          ? 'dispensed'
          : ageDays > 1 && chance(rng, 0.6)
            ? 'verified'
            : 'issued';
      const createdAt = new Date(
        record.endsAt.getTime() + intBetween(rng, 20, 50) * 60_000,
      );
      const verifiedAt =
        status === 'issued'
          ? null
          : new Date(createdAt.getTime() + 2 * 3_600_000);
      const dispensedAt =
        status === 'dispensed'
          ? new Date(createdAt.getTime() + 5 * 3_600_000)
          : null;
      prescriptionRows.push({
        id: rxId,
        hospitalId: record.hospitalId,
        recordId: record.id,
        doctorId: record.doctorId,
        patientId: record.patientId,
        issuedById: doctorByProfile.get(record.doctorId)!.userId,
        status,
        verifiedById: verifiedAt ? PHARMACIST_ID : null,
        verifiedAt,
        dispensedById: dispensedAt ? PHARMACIST_ID : null,
        dispensedAt,
        createdAt,
      });
      prescriptionEvents.push({
        at: createdAt,
        actorId: doctorByProfile.get(record.doctorId)!.userId,
        action: 'prescription.create',
        entityType: 'prescription',
        entityId: rxId,
        hospitalId: record.hospitalId,
      });
      if (verifiedAt)
        prescriptionEvents.push({
          at: verifiedAt,
          actorId: PHARMACIST_ID,
          action: 'prescription.verify',
          entityType: 'prescription',
          entityId: rxId,
          hospitalId: record.hospitalId,
        });
      if (dispensedAt)
        prescriptionEvents.push({
          at: dispensedAt,
          actorId: PHARMACIST_ID,
          action: 'prescription.dispense',
          entityType: 'prescription',
          entityId: rxId,
          hospitalId: record.hospitalId,
        });

      const seededItems: SeededPrescriptionItem[] = [];
      items.forEach((item, index) => {
        const medicine = medicineByKey.get(item.key)!;
        const itemId = `demo-rx-item-${rxSeq}-${index + 1}`;
        prescriptionItemRows.push({
          id: itemId,
          hospitalId: record.hospitalId,
          prescriptionId: rxId,
          medicineId: medicine.id,
          medicineName: medicine.name,
          form: medicine.form,
          dosage: item.dosage,
          frequency: item.frequency,
          durationDays: item.durationDays,
          instructions: item.instructions,
          quantity: item.quantity,
          position: index + 1,
          createdAt,
        });
        if (status === 'dispensed') {
          seededItems.push({
            id: itemId,
            medicineName: medicine.name,
            quantity: item.quantity,
            unitCostMinor: item.unitCostMinor,
          });
          // FIFO: earliest-expiring in-date batch first.
          const appointmentDay = record.endsAt.toISOString().slice(0, 10);
          const batches = [...medicine.batches]
            .filter((b) => b.expiryDate > appointmentDay)
            .sort((a, b) => a.expiryDate.localeCompare(b.expiryDate));
          let remaining = item.quantity;
          for (const [bi, batch] of batches.entries()) {
            if (remaining <= 0) break;
            const take = Math.min(remaining, batch.quantity);
            allocationRows.push({
              id: `demo-alloc-${rxSeq}-${index + 1}-${bi + 1}`,
              hospitalId: record.hospitalId,
              prescriptionId: rxId,
              batchId: batch.id,
              quantity: take,
              createdAt: dispensedAt ?? createdAt,
            });
            remaining -= take;
          }
        }
      });
      if (seededItems.length)
        dispensedItemsByAppointment.set(record.appointmentId, seededItems);
    }
    if (prescriptionRows.length)
      await tx.insert(schema.prescription).values(prescriptionRows);
    if (prescriptionItemRows.length)
      await tx.insert(schema.prescriptionItem).values(prescriptionItemRows);
    if (allocationRows.length)
      await tx.insert(schema.dispensingAllocation).values(allocationRows);

    // Lab orders with coherent results and approvals.
    const testByCode = new Map(DEMO.labTests.map((t) => [t.code, t]));
    const testsForScenario = (
      scenario: ScenarioKey,
    ): Array<(typeof DEMO.labTests)[number]['code']> => {
      switch (scenario) {
        case 'diabetes':
          return ['FBS', 'HBA1C', 'CREAT'];
        case 'cardiac_review':
          return ['LIPID', 'CBC'];
        case 'routine_check':
          return ['CBC', 'LIPID'];
        case 'hypertension':
          return ['CREAT', 'LIPID'];
        case 'urti':
          return ['CBC'];
        case 'fever':
          return ['CBC'];
        case 'gastroenteritis':
          return ['CBC'];
        default:
          return chance(rng, 0.25) ? ['CBC'] : [];
      }
    };
    const roundResult = (code: string, value: number) =>
      code === 'CREAT'
        ? Math.round(value * 100) / 100
        : code === 'LIPID' || code === 'FBS'
          ? Math.round(value)
          : Math.round(value * 10) / 10;

    interface SeededLabItem {
      id: string;
      testName: string;
      priceMinor: number;
    }
    const labItemsByAppointment = new Map<string, SeededLabItem[]>();
    interface ApprovedLab {
      orderId: string;
      doctorId: string;
      patientId: string;
      approvedAt: Date;
    }
    const approvedLabs: ApprovedLab[] = [];
    interface DispensedRx {
      rxId: string;
      patientId: string;
      dispensedAt: Date;
    }
    const dispensedRx: DispensedRx[] = [];
    for (const row of prescriptionRows) {
      if (row.status === 'dispensed') {
        dispensedRx.push({
          rxId: row.id as string,
          patientId: row.patientId as string,
          dispensedAt: row.dispensedAt as Date,
        });
      }
    }
    const labOrderRows: Array<typeof schema.labOrder.$inferInsert> = [];
    const labItemRows: Array<typeof schema.labOrderItem.$inferInsert> = [];
    const labEvents: Array<{
      at: Date;
      actorId: string;
      action: string;
      entityType: string;
      entityId: string;
      hospitalId: string;
    }> = [];
    let labSeq = 0;

    for (const record of seededRecords) {
      if (!record.clinical || record.hospitalId !== DEMO.hospital.id) continue;
      const codes = testsForScenario(record.clinical.scenario);
      if (!codes.length || !chance(rng, 0.6)) continue;
      labSeq += 1;
      const orderId = `demo-lab-order-${labSeq}`;
      const patient = patientByProfile.get(record.patientId)!;
      const ageDays =
        (seedNow.getTime() - record.endsAt.getTime()) / 86_400_000;
      const status =
        ageDays >= 5
          ? chance(rng, 0.88)
            ? 'approved'
            : 'rejected'
          : ageDays >= 2
            ? chance(rng, 0.45)
              ? 'result_submitted'
              : 'approved'
            : ageDays >= 1
              ? chance(rng, 0.5)
                ? 'sample_collected'
                : 'ordered'
              : 'ordered';
      const createdAt = new Date(record.endsAt.getTime() + 40 * 60_000);
      const receivedAt =
        status === 'ordered'
          ? null
          : new Date(createdAt.getTime() + 3 * 3_600_000);
      const hasResult =
        status === 'result_submitted' ||
        status === 'approved' ||
        status === 'rejected';
      const resultAt = hasResult
        ? new Date(createdAt.getTime() + 8 * 3_600_000)
        : null;
      const approvedAt =
        status === 'approved'
          ? new Date(createdAt.getTime() + 12 * 3_600_000)
          : null;
      labOrderRows.push({
        id: orderId,
        hospitalId: record.hospitalId,
        recordId: record.id,
        patientId: record.patientId,
        doctorId: record.doctorId,
        orderedById: doctorByProfile.get(record.doctorId)!.userId,
        status,
        receivedById: receivedAt ? LAB_TECH_ID : null,
        receivedAt,
        resultById: resultAt ? LAB_TECH_ID : null,
        resultAt,
        approvedById: approvedAt ? ADMIN_ID : null,
        approvedAt,
        rejectionNote:
          status === 'rejected' ? 'Sample haemolysed, please recollect' : null,
        reportObjectKey: null,
        reportFileName: null,
        createdAt,
      });
      labEvents.push({
        at: createdAt,
        actorId: doctorByProfile.get(record.doctorId)!.userId,
        action: 'lab_order.create',
        entityType: 'lab_order',
        entityId: orderId,
        hospitalId: record.hospitalId,
      });
      if (resultAt)
        labEvents.push({
          at: resultAt,
          actorId: LAB_TECH_ID,
          action: 'lab_order.result.submit',
          entityType: 'lab_order',
          entityId: orderId,
          hospitalId: record.hospitalId,
        });
      if (approvedAt) {
        labEvents.push({
          at: approvedAt,
          actorId: ADMIN_ID,
          action: 'lab_order.approve',
          entityType: 'lab_order',
          entityId: orderId,
          hospitalId: record.hospitalId,
        });
        approvedLabs.push({
          orderId,
          doctorId: record.doctorId,
          patientId: record.patientId,
          approvedAt,
        });
      }

      const seededItems: SeededLabItem[] = [];
      codes.forEach((codeName, index) => {
        const test = testByCode.get(codeName)!;
        const itemId = `demo-lab-item-${labSeq}-${index + 1}`;
        const male = patient.gender !== 'female';
        const min = male ? test.referenceMinMale : test.referenceMinFemale;
        const max = male ? test.referenceMaxMale : test.referenceMaxFemale;
        let resultValue: number | null = null;
        let resultFlag: string | null = null;
        if (hasResult) {
          const roll = rng();
          if (min !== null && max !== null) {
            const span = max - min;
            if (roll < 0.7) {
              resultValue = min + span * (0.15 + rng() * 0.65);
              resultFlag = 'normal';
            } else if (roll < 0.85) {
              resultValue = max + span * (0.05 + rng() * 0.2);
              resultFlag = 'high';
            } else {
              resultValue = Math.max(0.1, min - span * (0.05 + rng() * 0.15));
              resultFlag = 'low';
            }
          } else if (max !== null) {
            resultValue =
              roll < 0.75
                ? max * (0.55 + rng() * 0.35)
                : max * (1.05 + rng() * 0.25);
            resultFlag = resultValue > max ? 'high' : 'normal';
          } else {
            resultValue = min;
            resultFlag = 'normal';
          }
          resultValue = roundResult(codeName, resultValue ?? 0);
          if (max !== null && resultValue > max && resultFlag === 'normal')
            resultFlag = 'high';
        }
        labItemRows.push({
          id: itemId,
          hospitalId: record.hospitalId,
          orderId,
          testId: test.id,
          testName: test.name,
          unit: test.unit,
          referenceMinMale: test.referenceMinMale,
          referenceMaxMale: test.referenceMaxMale,
          referenceMinFemale: test.referenceMinFemale,
          referenceMaxFemale: test.referenceMaxFemale,
          priceMinor: test.priceMinor,
          resultValue,
          resultFlag,
          resultNote:
            resultFlag === 'normal' && chance(rng, 0.4)
              ? 'Within reference range'
              : resultFlag === 'high'
                ? 'Raised, correlate clinically'
                : resultFlag === 'low'
                  ? 'Low, correlate clinically'
                  : null,
          position: index + 1,
          createdAt,
        });
        if (status === 'approved')
          seededItems.push({
            id: itemId,
            testName: test.name,
            priceMinor: test.priceMinor,
          });
      });
      if (seededItems.length)
        labItemsByAppointment.set(record.appointmentId, seededItems);
    }
    if (labOrderRows.length)
      await tx.insert(schema.labOrder).values(labOrderRows);
    if (labItemRows.length)
      await tx.insert(schema.labOrderItem).values(labItemRows);

    // Invoices and insurance claims for completed visits.
    interface SeededInvoice {
      id: string;
      hospitalId: string;
      patientId: string;
      totalMinor: number;
      status: string;
      finalizedAt: Date | null;
      paidAt: Date | null;
    }
    const invoices: SeededInvoice[] = [];
    const invoiceRows: Array<typeof schema.invoice.$inferInsert> = [];
    const invoiceItemRows: Array<typeof schema.invoiceItem.$inferInsert> = [];
    const invoiceEvents: Array<{
      at: Date;
      actorId: string;
      action: string;
      entityType: string;
      entityId: string;
      hospitalId: string;
    }> = [];
    let invoiceSeq = 0;

    for (const appointment of appointmentRows) {
      if (appointment.status !== 'completed' || !chance(rng, 0.78)) continue;
      invoiceSeq += 1;
      const invoiceId = `demo-inv-${invoiceSeq}`;
      const doctor = doctorByProfile.get(appointment.doctorId)!;
      const items: Array<{
        description: string;
        sourceType: string;
        sourceId: string;
        quantity: number;
        unitPriceMinor: number;
      }> = [
        {
          description: 'Consultation fee',
          sourceType: 'consultation',
          sourceId: appointment.doctorId,
          quantity: 1,
          unitPriceMinor: doctor.feeMinor,
        },
      ];
      for (const labItem of labItemsByAppointment.get(appointment.id) ?? []) {
        items.push({
          description: `Lab: ${labItem.testName}`,
          sourceType: 'lab',
          sourceId: labItem.id,
          quantity: 1,
          unitPriceMinor: labItem.priceMinor,
        });
      }
      for (const rxItem of dispensedItemsByAppointment.get(appointment.id) ??
        []) {
        items.push({
          description: `Pharmacy: ${rxItem.medicineName}`,
          sourceType: 'pharmacy',
          sourceId: rxItem.id,
          quantity: rxItem.quantity,
          unitPriceMinor: rxItem.unitCostMinor,
        });
      }
      const totalMinor = items.reduce(
        (sum, item) => sum + item.quantity * item.unitPriceMinor,
        0,
      );
      const ageDays =
        (seedNow.getTime() - appointment.endsAt.getTime()) / 86_400_000;
      const roll = rng();
      const status =
        ageDays > 6
          ? roll < 0.7
            ? 'paid'
            : 'finalized'
          : ageDays > 2
            ? roll < 0.35
              ? 'paid'
              : roll < 0.75
                ? 'finalized'
                : 'draft'
            : roll < 0.15
              ? 'paid'
              : roll < 0.6
                ? 'finalized'
                : 'draft';
      const createdAt = new Date(appointment.endsAt.getTime() + 2 * 3_600_000);
      const plannedFinalizedAt = new Date(
        appointment.endsAt.getTime() + 26 * 3_600_000,
      );
      // Never seed future finalize/payment timestamps on fresh data.
      const effectiveStatus =
        status !== 'draft' &&
        plannedFinalizedAt.getTime() > seedNow.getTime() - 2 * 3_600_000
          ? 'draft'
          : status;
      const finalizedAt =
        effectiveStatus === 'draft' ? null : plannedFinalizedAt;
      const paidAt =
        effectiveStatus === 'paid' && finalizedAt
          ? new Date(
              Math.min(
                finalizedAt.getTime() + intBetween(rng, 2, 30) * 3_600_000,
                seedNow.getTime() - 10 * 60_000,
              ),
            )
          : null;
      invoiceRows.push({
        id: invoiceId,
        hospitalId: appointment.hospitalId,
        appointmentId: appointment.id,
        patientId: appointment.patientId,
        currency: 'INR',
        status: effectiveStatus,
        totalMinor,
        finalizedAt,
        finalizedById: finalizedAt ? ACCOUNTANT_ID : null,
        paidAt,
        paidById: paidAt ? ACCOUNTANT_ID : null,
        receiptSentAt: paidAt,
        createdAt,
      });
      invoices.push({
        id: invoiceId,
        hospitalId: appointment.hospitalId,
        patientId: appointment.patientId,
        totalMinor,
        status: effectiveStatus,
        finalizedAt,
        paidAt,
      });
      invoiceEvents.push({
        at: createdAt,
        actorId: ACCOUNTANT_ID,
        action: 'invoice.create',
        entityType: 'invoice',
        entityId: invoiceId,
        hospitalId: appointment.hospitalId,
      });
      if (finalizedAt)
        invoiceEvents.push({
          at: finalizedAt,
          actorId: ACCOUNTANT_ID,
          action: 'invoice.finalize',
          entityType: 'invoice',
          entityId: invoiceId,
          hospitalId: appointment.hospitalId,
        });
      if (paidAt)
        invoiceEvents.push({
          at: paidAt,
          actorId: ACCOUNTANT_ID,
          action: 'invoice.payment.record',
          entityType: 'invoice',
          entityId: invoiceId,
          hospitalId: appointment.hospitalId,
        });
      items.forEach((item, index) => {
        invoiceItemRows.push({
          id: `demo-inv-item-${invoiceSeq}-${index + 1}`,
          hospitalId: appointment.hospitalId,
          invoiceId,
          description: item.description,
          sourceType: item.sourceType,
          sourceId: item.sourceId,
          quantity: item.quantity,
          unitPriceMinor: item.unitPriceMinor,
          amountMinor: item.quantity * item.unitPriceMinor,
          position: index + 1,
          createdAt,
        });
      });
    }
    if (invoiceRows.length) await tx.insert(schema.invoice).values(invoiceRows);
    if (invoiceItemRows.length)
      await tx.insert(schema.invoiceItem).values(invoiceItemRows);

    const INSURERS = [
      { name: 'Star Health Insurance', prefix: 'STH' },
      { name: 'HDFC Ergo General Insurance', prefix: 'HDFC' },
      { name: 'ICICI Lombard', prefix: 'ICICI' },
      { name: 'Niva Bupa Health Insurance', prefix: 'NBUPA' },
      { name: 'Care Health Insurance', prefix: 'CARE' },
    ] as const;
    const claimRows: Array<typeof schema.insuranceClaim.$inferInsert> = [];
    const claimEvents: Array<{
      at: Date;
      actorId: string;
      action: string;
      entityType: string;
      entityId: string;
      hospitalId: string;
    }> = [];
    let claimSeq = 0;
    for (const invoice of invoices) {
      if (invoice.status === 'draft' || !chance(rng, 0.35)) continue;
      claimSeq += 1;
      const claimId = `demo-claim-${claimSeq}`;
      const insurer = pick(rng, INSURERS);
      const claimedAmountMinor = chance(rng, 0.9)
        ? invoice.totalMinor
        : Math.round(invoice.totalMinor * 0.8);
      const submittedAt = new Date(
        (invoice.finalizedAt ?? invoice.paidAt ?? seedNow).getTime() +
          24 * 3_600_000,
      );
      if (submittedAt.getTime() > seedNow.getTime()) continue;
      const ageDays = (seedNow.getTime() - submittedAt.getTime()) / 86_400_000;
      const roll = rng();
      const status =
        ageDays > 9
          ? roll < 0.6
            ? 'approved'
            : roll < 0.75
              ? 'rejected'
              : 'submitted'
          : roll < 0.2
            ? 'approved'
            : 'submitted';
      const decidedAt =
        status === 'submitted'
          ? null
          : new Date(
              submittedAt.getTime() + intBetween(rng, 2, 5) * 86_400_000,
            );
      claimRows.push({
        id: claimId,
        hospitalId: invoice.hospitalId,
        invoiceId: invoice.id,
        insurerName: insurer.name,
        policyNumber: `${insurer.prefix}/2026/${intBetween(rng, 100000, 999999)}`,
        claimReference: `CLM-${intBetween(rng, 100000, 999999)}`,
        claimedAmountMinor,
        approvedAmountMinor:
          status === 'approved'
            ? Math.round((claimedAmountMinor * intBetween(rng, 85, 100)) / 100)
            : null,
        status,
        notes:
          status === 'approved'
            ? 'Approved as per policy schedule.'
            : status === 'rejected'
              ? pick(rng, [
                  'Investigation reports not attached',
                  'Pre-authorisation not obtained for this procedure',
                ])
              : null,
        submittedById: ACCOUNTANT_ID,
        decidedById: decidedAt ? ADMIN_ID : null,
        decidedAt,
        createdAt: submittedAt,
      });
      claimEvents.push({
        at: submittedAt,
        actorId: ACCOUNTANT_ID,
        action: 'insurance_claim.create',
        entityType: 'invoice',
        entityId: invoice.id,
        hospitalId: invoice.hospitalId,
      });
      if (decidedAt)
        claimEvents.push({
          at: decidedAt,
          actorId: ADMIN_ID,
          action: 'insurance_claim.decide',
          entityType: 'invoice',
          entityId: invoice.id,
          hospitalId: invoice.hospitalId,
        });
    }
    if (claimRows.length)
      await tx.insert(schema.insuranceClaim).values(claimRows);

    // Recent notifications so inboxes are alive on first sign-in. Older
    // events are already read; the newest day stays unread.
    interface NotificationSeed {
      at: Date;
      recipientId: string;
      type: string;
      title: string;
      body: string;
      link: string;
      entityType: string;
      entityId: string;
      hospitalId: string;
    }
    const notificationSeeds: NotificationSeed[] = [];
    for (const lab of approvedLabs) {
      if ((seedNow.getTime() - lab.approvedAt.getTime()) / 86_400_000 > 10)
        continue;
      const doctorUser = doctorByProfile.get(lab.doctorId)!.userId;
      const patientUser = patientByProfile.get(lab.patientId)!.userId;
      for (const recipientId of new Set([doctorUser, patientUser])) {
        notificationSeeds.push({
          at: lab.approvedAt,
          recipientId,
          type: 'lab.approved',
          title: 'Lab report approved',
          body: 'A lab report for your encounter has been approved and is ready to view.',
          link: '/lab',
          entityType: 'lab_order',
          entityId: lab.orderId,
          hospitalId: DEMO.hospital.id,
        });
      }
    }
    for (const rx of dispensedRx) {
      if ((seedNow.getTime() - rx.dispensedAt.getTime()) / 86_400_000 > 10)
        continue;
      notificationSeeds.push({
        at: rx.dispensedAt,
        recipientId: patientByProfile.get(rx.patientId)!.userId,
        type: 'prescription.ready',
        title: 'Prescription ready at pharmacy',
        body: 'Your prescription has been dispensed and is ready.',
        link: '/patients',
        entityType: 'prescription',
        entityId: rx.rxId,
        hospitalId: DEMO.hospital.id,
      });
    }
    for (const invoice of invoices) {
      if (
        invoice.finalizedAt &&
        (seedNow.getTime() - invoice.finalizedAt.getTime()) / 86_400_000 <= 10
      ) {
        notificationSeeds.push({
          at: invoice.finalizedAt,
          recipientId: patientByProfile.get(invoice.patientId)!.userId,
          type: 'invoice.generated',
          title: 'Invoice generated',
          body: `Your invoice total is INR ${(invoice.totalMinor / 100).toFixed(2)}.`,
          link: '/profile',
          entityType: 'invoice',
          entityId: invoice.id,
          hospitalId: invoice.hospitalId,
        });
      }
      if (
        invoice.paidAt &&
        (seedNow.getTime() - invoice.paidAt.getTime()) / 86_400_000 <= 10
      ) {
        notificationSeeds.push({
          at: invoice.paidAt,
          recipientId: patientByProfile.get(invoice.patientId)!.userId,
          type: 'payment.received',
          title: 'Payment received',
          body: `Your invoice payment of INR ${(invoice.totalMinor / 100).toFixed(2)} has been recorded.`,
          link: '/profile',
          entityType: 'invoice',
          entityId: invoice.id,
          hospitalId: invoice.hospitalId,
        });
      }
    }
    notificationSeeds.sort((a, b) => b.at.getTime() - a.at.getTime());
    const notificationRows = notificationSeeds.slice(0, 14).map((n, i) => ({
      id: `demo-notif-${i + 1}`,
      hospitalId: n.hospitalId,
      recipientId: n.recipientId,
      type: n.type,
      title: n.title,
      body: n.body,
      link: n.link,
      entityType: n.entityType,
      entityId: n.entityId,
      emailSentAt: null,
      emailError: null,
      readAt:
        (seedNow.getTime() - n.at.getTime()) / 86_400_000 > 1 ? n.at : null,
      createdAt: n.at,
    }));
    if (notificationRows.length)
      await tx.insert(schema.notification).values(notificationRows);

    // Audit history reconstructed from the seeded events above.
    type AuditEvent = {
      at: Date;
      actorId: string;
      action: string;
      entityType: string;
      entityId: string;
      hospitalId: string;
    };
    const auditEvents: AuditEvent[] = [
      ...appointmentRows
        .filter(
          (a) =>
            a.status === 'completed' ||
            a.status === 'cancelled' ||
            a.status === 'no_show',
        )
        .map((a) => ({
          at: a.endsAt,
          actorId: doctorByProfile.get(a.doctorId)!.userId,
          action: 'appointment.status.update',
          entityType: 'appointment',
          entityId: a.id,
          hospitalId: a.hospitalId,
        })),
      ...prescriptionEvents,
      ...labEvents,
      ...invoiceEvents,
      ...claimEvents,
      {
        at: new Date(seedNow.getTime() - 2 * 86_400_000),
        actorId: 'demo-nurse',
        action: 'bed.admit',
        entityType: 'bed',
        entityId: 'demo-bed-a1',
        hospitalId: DEMO.hospital.id,
      },
    ].sort((a, b) => a.at.getTime() - b.at.getTime());
    if (auditEvents.length) {
      await tx.insert(schema.auditLog).values(
        auditEvents.map((event, i) => ({
          id: `demo-audit-${i + 1}`,
          actorId: event.actorId,
          hospitalId: event.hospitalId,
          action: event.action,
          entityType: event.entityType,
          entityId: event.entityId,
          createdAt: event.at,
        })),
      );
    }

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
    hospitals.length < 2 ||
    !hospitals.some(
      (h) => h.id === DEMO.hospital.id && h.name === DEMO.hospital.name,
    )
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
      .where(
        inArray(schema.doctor.hospitalId, [
          DEMO.hospital.id,
          DEMO.secondHospital.id,
        ]),
      ),
    db
      .select({ id: schema.patient.id })
      .from(schema.patient)
      .where(
        inArray(schema.patient.hospitalId, [
          DEMO.hospital.id,
          DEMO.secondHospital.id,
        ]),
      ),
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
    seededDoctors.length !== 8 ||
    seededPatients.length !== 30 ||
    seededAppointments.length < DEMO.appointments.length ||
    seededRecords.length < DEMO.medicalRecords.length
  ) {
    fail(
      'Seeding failed: demo clinical master data (departments, doctor, patient, appointments, or medical records) is incomplete. Run this command again.',
    );
  }

  await closeDatabase(3);
}
