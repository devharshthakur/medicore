import { randomUUID } from 'node:crypto';

import { db, schema, writeAudit } from '@medcore/db';
import { desc, eq } from 'drizzle-orm';
import { OrganizationWorkflowError } from './errors';

export interface OrganizationAuditMetadata {
  actorId: string;
  ipAddress?: string | null;
  userAgent?: string | null;
}

function slugify(name: string): string {
  const base = name
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);

  return base || 'hospital';
}

export async function listVerifiedHospitals() {
  return db
    .select({ id: schema.hospital.id, name: schema.organization.name })
    .from(schema.hospital)
    .innerJoin(
      schema.organization,
      eq(schema.hospital.id, schema.organization.id),
    )
    .where(eq(schema.hospital.status, 'verified'));
}

export async function listAllHospitals() {
  return db
    .select({
      id: schema.hospital.id,
      name: schema.organization.name,
      slug: schema.organization.slug,
      timeZone: schema.hospital.timeZone,
      status: schema.hospital.status,
      verifiedAt: schema.hospital.verifiedAt,
      createdAt: schema.hospital.createdAt,
    })
    .from(schema.hospital)
    .innerJoin(
      schema.organization,
      eq(schema.hospital.id, schema.organization.id),
    )
    .orderBy(desc(schema.hospital.createdAt));
}

export async function createHospital(
  input: { name: string; timeZone: string; slug?: string },
  audit: OrganizationAuditMetadata,
) {
  const id = randomUUID();
  let slug = input.slug ?? slugify(input.name);

  const [slugTaken] = await db
    .select({ id: schema.organization.id })
    .from(schema.organization)
    .where(eq(schema.organization.slug, slug))
    .limit(1);

  if (slugTaken) {
    if (input.slug) {
      throw new OrganizationWorkflowError('hospital_slug_taken');
    }

    slug = `${slug}-${id.slice(0, 8)}`;
  }

  const hospital = await db.transaction(async (tx) => {
    await tx.insert(schema.organization).values({ id, name: input.name, slug });
    const [created] = await tx
      .insert(schema.hospital)
      .values({ id, timeZone: input.timeZone })
      .returning();

    return created;
  });

  if (!hospital) {
    throw new OrganizationWorkflowError('hospital_create_failed');
  }

  await writeAudit({
    actorId: audit.actorId,
    hospitalId: hospital.id,
    action: 'hospital.create',
    entityType: 'hospital',
    entityId: hospital.id,
    ipAddress: audit.ipAddress,
    userAgent: audit.userAgent,
    metadata: { name: input.name, slug, timeZone: input.timeZone },
  });

  return {
    id: hospital.id,
    name: input.name,
    slug,
    status: hospital.status,
    verifiedAt: hospital.verifiedAt,
  };
}

export async function verifyHospital(
  id: string,
  audit: OrganizationAuditMetadata,
) {
  const [row] = await db
    .select({ hospital: schema.hospital, name: schema.organization.name })
    .from(schema.hospital)
    .innerJoin(
      schema.organization,
      eq(schema.hospital.id, schema.organization.id),
    )
    .where(eq(schema.hospital.id, id))
    .limit(1);

  if (!row) {
    throw new OrganizationWorkflowError('hospital_not_found');
  }

  if (row.hospital.status === 'suspended') {
    throw new OrganizationWorkflowError('hospital_suspended');
  }

  if (row.hospital.status === 'verified') {
    return {
      id,
      name: row.name,
      status: row.hospital.status,
      verifiedAt: row.hospital.verifiedAt,
    };
  }

  const [updated] = await db
    .update(schema.hospital)
    .set({ status: 'verified', verifiedAt: new Date() })
    .where(eq(schema.hospital.id, id))
    .returning();

  await writeAudit({
    actorId: audit.actorId,
    hospitalId: id,
    action: 'hospital.verify',
    entityType: 'hospital',
    entityId: id,
    ipAddress: audit.ipAddress,
    userAgent: audit.userAgent,
  });

  return {
    id,
    name: row.name,
    status: updated?.status,
    verifiedAt: updated?.verifiedAt,
  };
}
