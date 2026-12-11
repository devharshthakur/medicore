import { randomUUID } from 'node:crypto';

import { type Database, schema } from '@medcore/db';
import type { AddressInput } from '@medcore/shared/schemas';
import type { AddressDto } from '@medcore/shared/types';
import { and, eq, gt, inArray, isNull } from 'drizzle-orm';

import { AppError } from '#utils/app-error.ts';
import type { AuthContext } from '#utils/session.ts';

type QueryExecutor = Pick<Database, 'select' | 'insert' | 'update' | 'delete'>;

export async function assertNoUpcomingAppointments(
  executor: Pick<Database, 'select'>,
  profile: 'doctor' | 'patient',
  id: string,
): Promise<void> {
  const [appointment] = await executor
    .select({ id: schema.appointment.id })
    .from(schema.appointment)
    .where(
      and(
        eq(
          profile === 'doctor'
            ? schema.appointment.doctorId
            : schema.appointment.patientId,
          id,
        ),
        isNull(schema.appointment.deletedAt),
        inArray(schema.appointment.status, [
          'pending',
          'confirmed',
          'in_progress',
        ]),
        gt(schema.appointment.startsAt, new Date()),
      ),
    )
    .limit(1);
  if (appointment) {
    throw new AppError({
      status: 409,
      code: 'CONFLICT',
      message: 'Cannot archive a profile with upcoming active appointments',
    });
  }
}

export function resolveScopedHospitalId(
  actor: AuthContext,
  requestedHospitalId?: string,
): string | undefined {
  if (actor.user.role === 'super-admin') {
    return requestedHospitalId;
  }

  if (!actor.user.hospitalId) {
    throw new AppError({
      status: 403,
      code: 'FORBIDDEN',
      message: 'Forbidden',
    });
  }

  if (requestedHospitalId && requestedHospitalId !== actor.user.hospitalId) {
    throw new AppError({
      status: 403,
      code: 'FORBIDDEN',
      message: 'Forbidden',
    });
  }

  return actor.user.hospitalId;
}

export async function requireHospitalRecord(
  executor: Pick<Database, 'select'>,
  hospitalId: string,
): Promise<{ id: string; name: string }> {
  const [row] = await executor
    .select({
      id: schema.hospital.id,
      name: schema.organization.name,
    })
    .from(schema.hospital)
    .innerJoin(
      schema.organization,
      eq(schema.hospital.id, schema.organization.id),
    )
    .where(eq(schema.hospital.id, hospitalId))
    .limit(1);

  if (!row) {
    throw new AppError({
      status: 404,
      code: 'HOSPITAL_NOT_FOUND',
      message: 'Hospital not found',
    });
  }

  return row;
}

export function escapeLikePattern(term: string): string {
  return term.replace(/[\\%_]/g, '\\$&');
}

interface PostgresErrorShape {
  code?: string;
  constraint_name?: string;
  constraint?: string;
  cause?: PostgresErrorShape;
}

export function getUniqueConstraintName(error: unknown): string | null {
  let current = error as PostgresErrorShape | undefined;

  while (current && typeof current === 'object') {
    if (current.code === '23505') {
      return current.constraint_name ?? current.constraint ?? '';
    }
    current = current.cause;
  }

  return null;
}

export function toAddressDto(
  row: typeof schema.address.$inferSelect | null | undefined,
): AddressDto | null {
  if (!row) {
    return null;
  }

  return {
    id: row.id,
    line1: row.line1,
    line2: row.line2,
    city: row.city,
    state: row.state,
    postalCode: row.postalCode,
    country: row.country,
  };
}

export async function upsertHospitalAddress(
  tx: QueryExecutor,
  hospitalId: string,
  currentAddressId: string | null,
  addressInput: AddressInput | null | undefined,
): Promise<string | null> {
  if (addressInput === undefined) {
    return currentAddressId;
  }

  if (addressInput === null) {
    if (currentAddressId) {
      await tx
        .delete(schema.address)
        .where(eq(schema.address.id, currentAddressId));
    }
    return null;
  }

  const values = {
    line1: addressInput.line1,
    line2: addressInput.line2 ?? null,
    city: addressInput.city,
    state: addressInput.state,
    postalCode: addressInput.postalCode,
    country: addressInput.country,
  };

  if (currentAddressId) {
    await tx
      .update(schema.address)
      .set(values)
      .where(eq(schema.address.id, currentAddressId));
    return currentAddressId;
  }

  const id = randomUUID();
  await tx.insert(schema.address).values({
    id,
    hospitalId,
    ...values,
  });

  return id;
}
