import { createHash, randomBytes, randomUUID } from 'node:crypto';

import { db, schema, writeAudit } from '@medcore/db';
import {
  APP_ROLES,
  INVITATION_STATUSES,
  allowedInviteRoles,
  type AppRole,
  type InvitationStatus,
} from '@medcore/shared/constants';
import type { InvitationListItemDto } from '@medcore/shared/types';
import { and, desc, eq, inArray, sql, type SQL } from 'drizzle-orm';
import { OrganizationWorkflowError } from './errors';
import type { OrganizationAuditMetadata } from './hospitals';

export { allowedInviteRoles };

export function assertInvitationRole(
  inviterRole: AppRole,
  invitedRole: AppRole,
): void {
  if (!allowedInviteRoles(inviterRole).includes(invitedRole)) {
    throw new OrganizationWorkflowError('invitation_role_forbidden');
  }
}

export function isInvitableRole(role: string): role is AppRole {
  return (
    role !== 'super-admin' && (APP_ROLES as readonly string[]).includes(role)
  );
}

function normalizeInvitationStatus(
  status: string,
  expiresAt: Date,
  now: number,
): InvitationStatus {
  if (status === 'pending' && expiresAt.getTime() <= now) {
    return 'expired';
  }

  if ((INVITATION_STATUSES as readonly string[]).includes(status)) {
    return status as InvitationStatus;
  }

  return 'pending';
}

export async function listInvitations(filter: {
  hospitalId?: string;
  roles?: readonly AppRole[];
}): Promise<InvitationListItemDto[]> {
  const conditions: SQL[] = [];

  if (filter.hospitalId) {
    conditions.push(eq(schema.invitation.organizationId, filter.hospitalId));
  }

  if (filter.roles) {
    if (filter.roles.length === 0) {
      return [];
    }

    conditions.push(inArray(schema.invitation.role, [...filter.roles]));
  }

  const rows = await db
    .select({
      id: schema.invitation.id,
      email: schema.invitation.email,
      role: schema.invitation.role,
      status: schema.invitation.status,
      hospitalId: schema.invitation.organizationId,
      hospitalName: schema.organization.name,
      createdAt: schema.invitation.createdAt,
      expiresAt: schema.invitation.expiresAt,
      acceptedAt: schema.invitation.acceptedAt,
    })
    .from(schema.invitation)
    .innerJoin(
      schema.organization,
      eq(schema.invitation.organizationId, schema.organization.id),
    )
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(desc(schema.invitation.createdAt));

  const now = Date.now();

  return rows
    .filter(
      (row): row is typeof row & { role: AppRole } =>
        typeof row.role === 'string' &&
        (APP_ROLES as readonly string[]).includes(row.role),
    )
    .map((row) => ({
      id: row.id,
      email: row.email,
      role: row.role,
      status: normalizeInvitationStatus(row.status, row.expiresAt, now),
      hospitalId: row.hospitalId,
      hospitalName: row.hospitalName,
      createdAt: row.createdAt,
      expiresAt: row.expiresAt,
      acceptedAt: row.acceptedAt,
    }));
}

export function generateInvitationToken(): string {
  return randomBytes(32).toString('base64url');
}

export function hashInvitationToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

interface InvitationEmail {
  to: string;
  subject: string;
  text: string;
}

export async function createInvitation(
  input: {
    email: string;
    role: AppRole;
    hospitalId: string;
    inviterId: string;
    inviterRole: AppRole;
    applicationUrl: string;
  },
  dependencies: {
    sendMail: (message: InvitationEmail) => Promise<unknown>;
    audit: OrganizationAuditMetadata;
  },
) {
  assertInvitationRole(input.inviterRole, input.role);

  const [hospital] = await db
    .select({ status: schema.hospital.status })
    .from(schema.hospital)
    .where(eq(schema.hospital.id, input.hospitalId))
    .limit(1);

  if (!hospital) {
    throw new OrganizationWorkflowError('invitation_hospital_not_found');
  }

  if (hospital.status !== 'verified') {
    throw new OrganizationWorkflowError('invitation_hospital_unverified');
  }

  const [existingUser] = await db
    .select({ id: schema.user.id })
    .from(schema.user)
    .where(sql`lower(${schema.user.email}) = ${input.email}`)
    .limit(1);

  if (existingUser) {
    throw new OrganizationWorkflowError('invitation_existing_user');
  }

  const token = generateInvitationToken();
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
  const id = randomUUID();

  await db.transaction(async (tx) => {
    await tx
      .update(schema.invitation)
      .set({ status: 'revoked' })
      .where(
        sql`${schema.invitation.organizationId} = ${input.hospitalId} and ${schema.invitation.email} = ${input.email} and ${schema.invitation.status} = 'pending'`,
      );
    await tx.insert(schema.invitation).values({
      id,
      organizationId: input.hospitalId,
      email: input.email,
      role: input.role,
      status: 'pending',
      tokenHash: hashInvitationToken(token),
      expiresAt,
      inviterId: input.inviterId,
    });
  });

  let link: string;

  try {
    const url = new URL('/auth/accept-invitation', input.applicationUrl);
    url.searchParams.set('token', token);
    link = url.toString();
  } catch {
    throw new Error('applicationUrl must be a valid URL');
  }

  await dependencies.sendMail({
    to: input.email,
    subject: 'You are invited to MedCore',
    text: `You have been invited as ${input.role}. Open this single-use link within 24 hours: ${link}`,
  });

  await writeAudit({
    actorId: dependencies.audit.actorId,
    hospitalId: input.hospitalId,
    action: 'invitation.create',
    entityType: 'invitation',
    entityId: id,
    ipAddress: dependencies.audit.ipAddress,
    userAgent: dependencies.audit.userAgent,
    metadata: { email: input.email, role: input.role },
  });

  return {
    id,
    email: input.email,
    role: input.role,
    hospitalId: input.hospitalId,
    expiresAt: expiresAt.toISOString(),
  };
}

export type AcceptInvitationOutcome =
  | {
      ok: true;
      userId: string;
      email: string;
      role: string;
      hospitalId: string;
      verificationSent: boolean;
    }
  | {
      ok: false;
      reason: 'invalid' | 'used' | 'expired' | 'hospital' | 'role' | 'exists';
    };

function isUniqueViolation(error: unknown): boolean {
  let current: unknown = error;

  for (
    let depth = 0;
    depth < 3 && typeof current === 'object' && current !== null;
    depth += 1
  ) {
    if ('code' in current && current.code === '23505') {
      return true;
    }

    current = 'cause' in current ? current.cause : null;
  }

  return false;
}

export async function acceptInvitation(
  input: { token: string; name: string; password: string },
  dependencies: {
    hashPassword: (password: string) => Promise<string>;
    sendVerificationOTP: (email: string) => Promise<unknown>;
  },
): Promise<AcceptInvitationOutcome> {
  const tokenHash = hashInvitationToken(input.token);
  const passwordHash = await dependencies.hashPassword(input.password);

  let outcome:
    | Exclude<AcceptInvitationOutcome, { ok: true }>
    | Omit<Extract<AcceptInvitationOutcome, { ok: true }>, 'verificationSent'>;

  try {
    outcome = await db.transaction(async (tx) => {
      const [invitation] = await tx
        .select()
        .from(schema.invitation)
        .where(eq(schema.invitation.tokenHash, tokenHash))
        .limit(1)
        .for('update');

      if (!invitation || !invitation.tokenHash) {
        return { ok: false, reason: 'invalid' };
      }

      if (invitation.status === 'accepted') {
        return { ok: false, reason: 'used' };
      }

      if (invitation.status !== 'pending') {
        return { ok: false, reason: 'invalid' };
      }

      const now = new Date();

      if (invitation.expiresAt.getTime() <= now.getTime()) {
        await tx
          .update(schema.invitation)
          .set({ status: 'expired' })
          .where(eq(schema.invitation.id, invitation.id));
        return { ok: false, reason: 'expired' };
      }

      const [hospital] = await tx
        .select({ status: schema.hospital.status })
        .from(schema.hospital)
        .where(eq(schema.hospital.id, invitation.organizationId))
        .limit(1);

      if (!hospital || hospital.status !== 'verified') {
        return { ok: false, reason: 'hospital' };
      }

      if (!invitation.role || !isInvitableRole(invitation.role)) {
        return { ok: false, reason: 'role' };
      }

      const [existing] = await tx
        .select({ id: schema.user.id })
        .from(schema.user)
        .where(sql`lower(${schema.user.email}) = ${invitation.email}`)
        .limit(1);

      if (existing) {
        return { ok: false, reason: 'exists' };
      }

      const userId = randomUUID();

      await tx.insert(schema.user).values({
        id: userId,
        name: input.name,
        email: invitation.email,
        emailVerified: false,
        role: invitation.role,
        hospitalId: invitation.organizationId,
      });
      await tx.insert(schema.account).values({
        id: randomUUID(),
        accountId: userId,
        providerId: 'credential',
        userId,
        password: passwordHash,
      });
      await tx
        .update(schema.invitation)
        .set({ status: 'accepted', acceptedAt: now, acceptedByUserId: userId })
        .where(eq(schema.invitation.id, invitation.id));

      return {
        ok: true,
        userId,
        email: invitation.email,
        role: invitation.role,
        hospitalId: invitation.organizationId,
      };
    });
  } catch (error) {
    if (isUniqueViolation(error)) {
      return { ok: false, reason: 'exists' };
    }

    throw error;
  }

  if (!outcome.ok) {
    return outcome;
  }

  let verificationSent = true;

  try {
    await dependencies.sendVerificationOTP(outcome.email);
  } catch {
    verificationSent = false;
  }

  return { ...outcome, verificationSent };
}
