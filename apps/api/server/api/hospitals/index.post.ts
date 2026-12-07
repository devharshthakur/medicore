import { randomUUID } from 'node:crypto';

import { db, schema } from '@medcore/db';
import { eq } from 'drizzle-orm';
import { defineHandler } from 'nitro';
import { HTTPError } from 'nitro/h3';
import { z } from 'zod';
import { assertTrustedOrigin, recordAudit, requireRole, requireVerified } from '#utils/session.ts';
import { readValidatedBody } from '#utils/validation.ts';

const bodySchema = z.object({
  name: z.string().trim().min(2).max(120),
  slug: z
    .string()
    .trim()
    .min(2)
    .max(80)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Use lowercase letters, numbers, and single hyphens')
    .optional(),
});

function slugify(name: string): string {
  const base = name
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);

  return base || 'hospital';
}

/**
 * `POST /api/hospitals` - Super Admin only. Creates the organization and the
 * hospital record together; the hospital starts pending until verified.
 */
export default defineHandler(async (event) => {
  assertTrustedOrigin(event);
  const context = await requireVerified(event);
  requireRole(context, ['super-admin']);

  const body = await readValidatedBody(event, bodySchema);
  const id = randomUUID();
  let slug = body.slug ?? slugify(body.name);

  const [slugTaken] = await db.select({ id: schema.organization.id }).from(schema.organization).where(eq(schema.organization.slug, slug)).limit(1);

  if (slugTaken) {
    if (body.slug) {
      throw new HTTPError({ status: 409, message: 'That slug is already in use' });
    }

    slug = `${slug}-${id.slice(0, 8)}`;
  }

  const hospital = await db.transaction(async (tx) => {
    await tx.insert(schema.organization).values({ id, name: body.name, slug });
    const [created] = await tx.insert(schema.hospital).values({ id }).returning();

    return created;
  });

  if (!hospital) {
    throw new HTTPError({ status: 500, message: 'Could not create the hospital' });
  }

  await recordAudit(event, {
    actorId: context.user.id,
    hospitalId: hospital.id,
    action: 'hospital.create',
    entityType: 'hospital',
    entityId: hospital.id,
    metadata: { name: body.name, slug },
  });

  return Response.json(
    {
      hospital: {
        id: hospital.id,
        name: body.name,
        slug,
        status: hospital.status,
        verifiedAt: hospital.verifiedAt,
      },
    },
    { status: 201 },
  );
});
