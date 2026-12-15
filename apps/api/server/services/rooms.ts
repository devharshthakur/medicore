import { randomUUID } from 'node:crypto';

import { db, schema, writeAudit } from '@medcore/db';
import type { RoomType } from '@medcore/shared/constants';
import type {
  AdmitPatientInput,
  CreateBedInput,
  CreateRoomInput,
  ListBedsQuery,
  UpdateRoomInput,
} from '@medcore/shared/schemas';
import type { BedDto, RoomDto } from '@medcore/shared/types';
import { and, asc, eq, isNull, type SQL } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';

import { AppError } from '#errors/app.ts';
import { requirePermission } from '#utils/permissions.ts';
import type { AuthContext, RequestMeta } from '#utils/session.ts';

const patientUser = alias(schema.user, 'bed_patient_user');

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

async function toRoomDtos(hospitalId: string): Promise<RoomDto[]> {
  const rooms = await db
    .select({
      room: schema.hospitalRoom,
      departmentName: schema.department.name,
    })
    .from(schema.hospitalRoom)
    .leftJoin(
      schema.department,
      eq(schema.hospitalRoom.departmentId, schema.department.id),
    )
    .where(eq(schema.hospitalRoom.hospitalId, hospitalId))
    .orderBy(asc(schema.hospitalRoom.name));

  const beds = await db
    .select({
      roomId: schema.hospitalBed.roomId,
      status: schema.hospitalBed.status,
    })
    .from(schema.hospitalBed)
    .where(eq(schema.hospitalBed.hospitalId, hospitalId));

  const counts = new Map<string, { total: number; occupied: number }>();
  for (const bed of beds) {
    const entry = counts.get(bed.roomId) ?? { total: 0, occupied: 0 };
    entry.total += 1;
    if (bed.status === 'occupied') {
      entry.occupied += 1;
    }
    counts.set(bed.roomId, entry);
  }

  return rooms.map(({ room, departmentName }) => ({
    id: room.id,
    hospitalId: room.hospitalId,
    departmentId: room.departmentId,
    departmentName,
    name: room.name,
    roomType: room.roomType as RoomType,
    dailyRateMinor: room.dailyRateMinor,
    isActive: room.isActive,
    bedCount: counts.get(room.id)?.total ?? 0,
    occupiedCount: counts.get(room.id)?.occupied ?? 0,
    createdAt: room.createdAt,
  }));
}

export async function listRooms(
  actor: AuthContext,
): Promise<{ rooms: RoomDto[] }> {
  requirePermission(actor, 'rooms.list');
  return { rooms: await toRoomDtos(requireHospitalId(actor)) };
}

export async function createRoom(
  actor: AuthContext,
  input: CreateRoomInput,
  meta: RequestMeta,
): Promise<RoomDto> {
  requirePermission(actor, 'rooms.create');
  const hospitalId = requireHospitalId(actor);

  return db.transaction(async (tx) => {
    if (input.departmentId) {
      const [department] = await tx
        .select({ id: schema.department.id })
        .from(schema.department)
        .where(
          and(
            eq(schema.department.id, input.departmentId),
            eq(schema.department.hospitalId, hospitalId),
          ),
        )
        .limit(1);
      if (!department) {
        throw new AppError({
          status: 400,
          code: 'BAD_REQUEST',
          message: 'Department not found in this hospital',
        });
      }
    }

    const [existing] = await tx
      .select({ id: schema.hospitalRoom.id })
      .from(schema.hospitalRoom)
      .where(
        and(
          eq(schema.hospitalRoom.hospitalId, hospitalId),
          eq(schema.hospitalRoom.name, input.name),
        ),
      )
      .limit(1);
    if (existing) {
      conflict('A room with this name already exists');
    }

    const roomId = randomUUID();
    await tx.insert(schema.hospitalRoom).values({
      id: roomId,
      hospitalId,
      departmentId: input.departmentId ?? null,
      name: input.name,
      roomType: input.roomType,
      dailyRateMinor: input.dailyRateMinor,
    });

    await writeAudit(
      {
        actorId: actor.user.id,
        hospitalId,
        action: 'room.create',
        entityType: 'hospital_room',
        entityId: roomId,
        ...meta,
      },
      tx,
    );

    const [created] = await tx
      .select({
        room: schema.hospitalRoom,
        departmentName: schema.department.name,
      })
      .from(schema.hospitalRoom)
      .leftJoin(
        schema.department,
        eq(schema.hospitalRoom.departmentId, schema.department.id),
      )
      .where(eq(schema.hospitalRoom.id, roomId))
      .limit(1);
    return {
      id: created!.room.id,
      hospitalId: created!.room.hospitalId,
      departmentId: created!.room.departmentId,
      departmentName: created!.departmentName,
      name: created!.room.name,
      roomType: created!.room.roomType as RoomType,
      dailyRateMinor: created!.room.dailyRateMinor,
      isActive: created!.room.isActive,
      bedCount: 0,
      occupiedCount: 0,
      createdAt: created!.room.createdAt,
    };
  });
}

export async function updateRoom(
  actor: AuthContext,
  roomId: string,
  input: UpdateRoomInput,
  meta: RequestMeta,
): Promise<RoomDto> {
  requirePermission(actor, 'rooms.update');
  const hospitalId = requireHospitalId(actor);

  const updatedRoomId = await db.transaction(async (tx) => {
    const [row] = await tx
      .select()
      .from(schema.hospitalRoom)
      .where(
        and(
          eq(schema.hospitalRoom.id, roomId),
          eq(schema.hospitalRoom.hospitalId, hospitalId),
        ),
      )
      .limit(1)
      .for('update');
    if (!row) {
      notFound('Room not found');
    }

    await tx
      .update(schema.hospitalRoom)
      .set({
        name: input.name ?? row!.name,
        roomType: input.roomType ?? row!.roomType,
        departmentId:
          input.departmentId === undefined
            ? row!.departmentId
            : input.departmentId,
        dailyRateMinor: input.dailyRateMinor ?? row!.dailyRateMinor,
        isActive: input.isActive ?? row!.isActive,
      })
      .where(eq(schema.hospitalRoom.id, row!.id));

    await writeAudit(
      {
        actorId: actor.user.id,
        hospitalId,
        action: 'room.update',
        entityType: 'hospital_room',
        entityId: row!.id,
        ...meta,
      },
      tx,
    );

    return row!.id;
  });

  void updatedRoomId;
  const rooms = await toRoomDtos(hospitalId);
  const room = rooms.find((entry) => entry.id === roomId);
  if (!room) {
    notFound('Room not found');
  }
  return room!;
}

async function loadBedDto(bedId: string): Promise<BedDto> {
  const [row] = await db
    .select({
      id: schema.hospitalBed.id,
      hospitalId: schema.hospitalBed.hospitalId,
      roomId: schema.hospitalBed.roomId,
      roomName: schema.hospitalRoom.name,
      label: schema.hospitalBed.label,
      status: schema.hospitalBed.status,
      assignmentId: schema.bedAssignment.id,
      patientId: schema.bedAssignment.patientId,
      patientName: patientUser.name,
      patientMrn: schema.patient.mrn,
      admittedAt: schema.bedAssignment.admittedAt,
    })
    .from(schema.hospitalBed)
    .innerJoin(
      schema.hospitalRoom,
      eq(schema.hospitalBed.roomId, schema.hospitalRoom.id),
    )
    .leftJoin(
      schema.bedAssignment,
      and(
        eq(schema.bedAssignment.bedId, schema.hospitalBed.id),
        isNull(schema.bedAssignment.dischargedAt),
      ),
    )
    .leftJoin(
      schema.patient,
      eq(schema.bedAssignment.patientId, schema.patient.id),
    )
    .leftJoin(patientUser, eq(schema.patient.userId, patientUser.id))
    .where(eq(schema.hospitalBed.id, bedId))
    .limit(1);

  if (!row) {
    notFound('Bed not found');
  }
  return {
    id: row!.id,
    hospitalId: row!.hospitalId,
    roomId: row!.roomId,
    roomName: row!.roomName,
    label: row!.label,
    status: row!.status,
    currentAssignmentId: row!.assignmentId,
    currentPatientId: row!.patientId,
    currentPatientName: row!.patientName,
    currentPatientMrn: row!.patientMrn,
    admittedAt: row!.admittedAt,
  };
}

export async function listBeds(
  actor: AuthContext,
  query: ListBedsQuery,
): Promise<{ beds: BedDto[] }> {
  requirePermission(actor, 'beds.list');
  const hospitalId = requireHospitalId(actor);

  const conditions: SQL[] = [eq(schema.hospitalBed.hospitalId, hospitalId)];
  if (query.roomId) {
    conditions.push(eq(schema.hospitalBed.roomId, query.roomId));
  }
  if (query.status) {
    conditions.push(eq(schema.hospitalBed.status, query.status));
  }

  const rows = await db
    .select({ id: schema.hospitalBed.id })
    .from(schema.hospitalBed)
    .where(and(...conditions))
    .orderBy(asc(schema.hospitalBed.label));

  const beds: BedDto[] = [];
  for (const row of rows) {
    beds.push(await loadBedDto(row.id));
  }
  return { beds };
}

export async function createBed(
  actor: AuthContext,
  roomId: string,
  input: CreateBedInput,
  meta: RequestMeta,
): Promise<BedDto> {
  requirePermission(actor, 'beds.create');
  const hospitalId = requireHospitalId(actor);

  const createdBedId = await db.transaction(async (tx) => {
    const [room] = await tx
      .select({ id: schema.hospitalRoom.id })
      .from(schema.hospitalRoom)
      .where(
        and(
          eq(schema.hospitalRoom.id, roomId),
          eq(schema.hospitalRoom.hospitalId, hospitalId),
        ),
      )
      .limit(1)
      .for('share');
    if (!room) {
      notFound('Room not found');
    }

    const [existing] = await tx
      .select({ id: schema.hospitalBed.id })
      .from(schema.hospitalBed)
      .where(
        and(
          eq(schema.hospitalBed.roomId, roomId),
          eq(schema.hospitalBed.label, input.label),
        ),
      )
      .limit(1);
    if (existing) {
      conflict('A bed with this label already exists in this room');
    }

    const bedId = randomUUID();
    await tx.insert(schema.hospitalBed).values({
      id: bedId,
      hospitalId,
      roomId,
      label: input.label,
    });

    await writeAudit(
      {
        actorId: actor.user.id,
        hospitalId,
        action: 'bed.create',
        entityType: 'hospital_bed',
        entityId: bedId,
        ...meta,
        metadata: { roomId },
      },
      tx,
    );

    return bedId;
  });
  return loadBedDto(createdBedId);
}

export async function admitPatientToBed(
  actor: AuthContext,
  bedId: string,
  input: AdmitPatientInput,
  meta: RequestMeta,
): Promise<BedDto> {
  requirePermission(actor, 'beds.admit');
  const hospitalId = requireHospitalId(actor);

  await db.transaction(async (tx) => {
    const [bed] = await tx
      .select()
      .from(schema.hospitalBed)
      .where(
        and(
          eq(schema.hospitalBed.id, bedId),
          eq(schema.hospitalBed.hospitalId, hospitalId),
        ),
      )
      .limit(1)
      .for('update');
    if (!bed) {
      notFound('Bed not found');
    }
    if (bed!.status !== 'available') {
      conflict('Bed is not available');
    }

    const [patient] = await tx
      .select({ id: schema.patient.id })
      .from(schema.patient)
      .where(
        and(
          eq(schema.patient.id, input.patientId),
          eq(schema.patient.hospitalId, hospitalId),
          isNull(schema.patient.deletedAt),
        ),
      )
      .limit(1)
      .for('share');
    if (!patient) {
      notFound('Patient not found');
    }

    const [active] = await tx
      .select({ id: schema.bedAssignment.id })
      .from(schema.bedAssignment)
      .where(
        and(
          eq(schema.bedAssignment.patientId, patient!.id),
          isNull(schema.bedAssignment.dischargedAt),
        ),
      )
      .limit(1);
    if (active) {
      conflict('Patient already has an active bed assignment');
    }

    const assignmentId = randomUUID();
    await tx.insert(schema.bedAssignment).values({
      id: assignmentId,
      hospitalId,
      bedId: bed!.id,
      patientId: patient!.id,
      admittedById: actor.user.id,
      notes: input.notes ?? null,
    });
    await tx
      .update(schema.hospitalBed)
      .set({ status: 'occupied' })
      .where(eq(schema.hospitalBed.id, bed!.id));

    await writeAudit(
      {
        actorId: actor.user.id,
        hospitalId,
        action: 'bed.admit',
        entityType: 'bed_assignment',
        entityId: assignmentId,
        ...meta,
        metadata: { bedId: bed!.id, patientId: patient!.id },
      },
      tx,
    );
  });
  return loadBedDto(bedId);
}

export async function dischargeBed(
  actor: AuthContext,
  bedId: string,
  meta: RequestMeta,
): Promise<BedDto> {
  requirePermission(actor, 'beds.discharge');
  const hospitalId = requireHospitalId(actor);

  await db.transaction(async (tx) => {
    const [bed] = await tx
      .select()
      .from(schema.hospitalBed)
      .where(
        and(
          eq(schema.hospitalBed.id, bedId),
          eq(schema.hospitalBed.hospitalId, hospitalId),
        ),
      )
      .limit(1)
      .for('update');
    if (!bed) {
      notFound('Bed not found');
    }

    const [assignment] = await tx
      .select()
      .from(schema.bedAssignment)
      .where(
        and(
          eq(schema.bedAssignment.bedId, bed!.id),
          isNull(schema.bedAssignment.dischargedAt),
        ),
      )
      .limit(1)
      .for('update');
    if (!assignment) {
      conflict('Bed has no active assignment');
    }

    await tx
      .update(schema.bedAssignment)
      .set({ dischargedAt: new Date(), dischargedById: actor.user.id })
      .where(eq(schema.bedAssignment.id, assignment!.id));
    await tx
      .update(schema.hospitalBed)
      .set({ status: 'available' })
      .where(eq(schema.hospitalBed.id, bed!.id));

    await writeAudit(
      {
        actorId: actor.user.id,
        hospitalId,
        action: 'bed.discharge',
        entityType: 'bed_assignment',
        entityId: assignment!.id,
        ...meta,
        metadata: { bedId: bed!.id, patientId: assignment!.patientId },
      },
      tx,
    );
  });
  return loadBedDto(bedId);
}
