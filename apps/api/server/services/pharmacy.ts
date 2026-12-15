import { randomUUID } from 'node:crypto';

import { db, schema, writeAudit, type Database } from '@medcore/db';
import type { PrescriptionForm } from '@medcore/shared/constants';
import type {
  CreateMedicineBatchInput,
  CreateMedicineInput,
  ListMedicinesQuery,
  UpdateMedicineInput,
} from '@medcore/shared/schemas';
import type { MedicineDto } from '@medcore/shared/types';
import { and, asc, eq, ilike, or, type SQL } from 'drizzle-orm';

import { AppError } from '#errors/app.ts';
import { requirePermission } from '#utils/permissions.ts';
import type { AuthContext, RequestMeta } from '#utils/session.ts';

type Reader = Pick<Database, 'select'>;

function notFound(message: string): never {
  throw new AppError({ status: 404, code: 'NOT_FOUND', message });
}

function conflict(message: string): never {
  throw new AppError({ status: 409, code: 'CONFLICT', message });
}

function requireHospitalId(actor: AuthContext): string {
  if (!actor.user.hospitalId) {
    throw new AppError({
      status: 403,
      code: 'FORBIDDEN',
      message: 'Forbidden',
    });
  }
  return actor.user.hospitalId;
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

async function toMedicineDto(
  executor: Reader,
  row: typeof schema.medicine.$inferSelect,
): Promise<MedicineDto> {
  const today = todayIso();
  const batches = await executor
    .select()
    .from(schema.medicineBatch)
    .where(eq(schema.medicineBatch.medicineId, row.id))
    .orderBy(asc(schema.medicineBatch.expiryDate));

  const totalQuantity = batches.reduce((sum, batch) => sum + batch.quantity, 0);
  const availableQuantity = batches
    .filter((batch) => batch.expiryDate >= today)
    .reduce((sum, batch) => sum + batch.quantity, 0);

  return {
    id: row.id,
    hospitalId: row.hospitalId,
    name: row.name,
    genericName: row.genericName,
    form: row.form as PrescriptionForm,
    unit: row.unit,
    reorderLevel: row.reorderLevel,
    isActive: row.isActive,
    totalQuantity,
    availableQuantity,
    isLowStock: availableQuantity <= row.reorderLevel,
    batches: batches.map((batch) => ({
      id: batch.id,
      batchNumber: batch.batchNumber,
      manufactureDate: batch.manufactureDate,
      expiryDate: batch.expiryDate,
      quantity: batch.quantity,
      unitCostMinor: batch.unitCostMinor,
      mrpMinor: batch.mrpMinor,
      isExpired: batch.expiryDate < today,
      createdAt: batch.createdAt,
    })),
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export async function listMedicines(
  actor: AuthContext,
  query: ListMedicinesQuery,
): Promise<{ medicines: MedicineDto[] }> {
  requirePermission(actor, 'medicines.list');
  const hospitalId = requireHospitalId(actor);

  const conditions: SQL[] = [eq(schema.medicine.hospitalId, hospitalId)];
  if (query.activeOnly) {
    conditions.push(eq(schema.medicine.isActive, true));
  }
  if (query.search) {
    const pattern = `%${query.search}%`;
    conditions.push(
      or(
        ilike(schema.medicine.name, pattern),
        ilike(schema.medicine.genericName, pattern),
      )!,
    );
  }

  const rows = await db
    .select()
    .from(schema.medicine)
    .where(and(...conditions))
    .orderBy(asc(schema.medicine.name));

  const medicines: MedicineDto[] = [];
  for (const row of rows) {
    medicines.push(await toMedicineDto(db, row));
  }
  return { medicines };
}

export async function createMedicine(
  actor: AuthContext,
  input: CreateMedicineInput,
  meta: RequestMeta,
): Promise<MedicineDto> {
  requirePermission(actor, 'medicines.create');
  const hospitalId = requireHospitalId(actor);

  return db.transaction(async (tx) => {
    const [existing] = await tx
      .select({ id: schema.medicine.id })
      .from(schema.medicine)
      .where(
        and(
          eq(schema.medicine.hospitalId, hospitalId),
          ilike(schema.medicine.name, input.name),
        ),
      )
      .limit(1);
    if (existing) {
      conflict('A medicine with this name already exists');
    }

    const [row] = await tx
      .insert(schema.medicine)
      .values({
        id: randomUUID(),
        hospitalId,
        name: input.name,
        genericName: input.genericName ?? null,
        form: input.form,
        unit: input.unit,
        reorderLevel: input.reorderLevel,
      })
      .returning();

    await writeAudit(
      {
        actorId: actor.user.id,
        hospitalId,
        action: 'medicine.create',
        entityType: 'medicine',
        entityId: row!.id,
        ...meta,
      },
      tx,
    );

    return toMedicineDto(tx, row!);
  });
}

export async function updateMedicine(
  actor: AuthContext,
  medicineId: string,
  input: UpdateMedicineInput,
  meta: RequestMeta,
): Promise<MedicineDto> {
  requirePermission(actor, 'medicines.update');
  const hospitalId = requireHospitalId(actor);

  return db.transaction(async (tx) => {
    const [row] = await tx
      .select()
      .from(schema.medicine)
      .where(
        and(
          eq(schema.medicine.id, medicineId),
          eq(schema.medicine.hospitalId, hospitalId),
        ),
      )
      .limit(1)
      .for('update');
    if (!row) {
      notFound('Medicine not found');
    }

    const [updated] = await tx
      .update(schema.medicine)
      .set({
        name: input.name ?? row!.name,
        genericName:
          input.genericName === undefined
            ? row!.genericName
            : input.genericName,
        form: input.form ?? row!.form,
        unit: input.unit ?? row!.unit,
        reorderLevel: input.reorderLevel ?? row!.reorderLevel,
        isActive: input.isActive ?? row!.isActive,
      })
      .where(eq(schema.medicine.id, row!.id))
      .returning();

    await writeAudit(
      {
        actorId: actor.user.id,
        hospitalId,
        action: 'medicine.update',
        entityType: 'medicine',
        entityId: row!.id,
        ...meta,
      },
      tx,
    );

    return toMedicineDto(tx, updated!);
  });
}

export async function createMedicineBatch(
  actor: AuthContext,
  medicineId: string,
  input: CreateMedicineBatchInput,
  meta: RequestMeta,
): Promise<MedicineDto> {
  requirePermission(actor, 'medicine-batches.create');
  const hospitalId = requireHospitalId(actor);

  if (input.expiryDate <= input.manufactureDate) {
    throw new AppError({
      status: 400,
      code: 'BAD_REQUEST',
      message: 'Expiry date must be after manufacture date',
    });
  }

  return db.transaction(async (tx) => {
    const [medicineRow] = await tx
      .select()
      .from(schema.medicine)
      .where(
        and(
          eq(schema.medicine.id, medicineId),
          eq(schema.medicine.hospitalId, hospitalId),
        ),
      )
      .limit(1)
      .for('share');
    if (!medicineRow) {
      notFound('Medicine not found');
    }

    const [existing] = await tx
      .select({ id: schema.medicineBatch.id })
      .from(schema.medicineBatch)
      .where(
        and(
          eq(schema.medicineBatch.medicineId, medicineId),
          eq(schema.medicineBatch.batchNumber, input.batchNumber),
        ),
      )
      .limit(1);
    if (existing) {
      conflict('A batch with this number already exists for this medicine');
    }

    const [batch] = await tx
      .insert(schema.medicineBatch)
      .values({
        id: randomUUID(),
        hospitalId,
        medicineId,
        batchNumber: input.batchNumber,
        manufactureDate: input.manufactureDate,
        expiryDate: input.expiryDate,
        quantity: input.quantity,
        unitCostMinor: input.unitCostMinor,
        mrpMinor: input.mrpMinor,
      })
      .returning();

    await writeAudit(
      {
        actorId: actor.user.id,
        hospitalId,
        action: 'medicine_batch.create',
        entityType: 'medicine_batch',
        entityId: batch!.id,
        ...meta,
        metadata: { medicineId, batchNumber: input.batchNumber },
      },
      tx,
    );

    const [fresh] = await tx
      .select()
      .from(schema.medicine)
      .where(eq(schema.medicine.id, medicineId))
      .limit(1);
    return toMedicineDto(tx, fresh!);
  });
}
