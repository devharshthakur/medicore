import { defineRelations } from 'drizzle-orm';

import * as schema from '../schema';

export const authRelations = defineRelations(schema, (r) => ({
  user: {
    sessions: r.many.session({
      from: r.user.id,
      to: r.session.userId,
    }),
    accounts: r.many.account({
      from: r.user.id,
      to: r.account.userId,
    }),
    memberships: r.many.member({
      from: r.user.id,
      to: r.member.userId,
    }),
    sentInvitations: r.many.invitation({
      from: r.user.id,
      to: r.invitation.inviterId,
    }),
    hospital: r.one.hospital({
      from: r.user.hospitalId,
      to: r.hospital.id,
    }),
  },
  session: {
    user: r.one.user({
      from: r.session.userId,
      to: r.user.id,
    }),
  },
  account: {
    user: r.one.user({
      from: r.account.userId,
      to: r.user.id,
    }),
  },
  organization: {
    members: r.many.member({
      from: r.organization.id,
      to: r.member.organizationId,
    }),
    invitations: r.many.invitation({
      from: r.organization.id,
      to: r.invitation.organizationId,
    }),
    hospital: r.one.hospital({
      from: r.organization.id,
      to: r.hospital.id,
    }),
  },
  member: {
    user: r.one.user({
      from: r.member.userId,
      to: r.user.id,
    }),
    organization: r.one.organization({
      from: r.member.organizationId,
      to: r.organization.id,
    }),
  },
  invitation: {
    organization: r.one.organization({
      from: r.invitation.organizationId,
      to: r.organization.id,
    }),
    inviter: r.one.user({
      from: r.invitation.inviterId,
      to: r.user.id,
    }),
  },
  hospital: {
    organization: r.one.organization({
      from: r.hospital.id,
      to: r.organization.id,
    }),
    patients: r.many.user({
      from: r.hospital.id,
      to: r.user.hospitalId,
    }),
  },
}));
