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
    refreshFamilies: r.many.refreshFamily({
      from: r.user.id,
      to: r.refreshFamily.userId,
    }),
    doctorProfile: r.one.doctor({
      from: r.user.id,
      to: r.doctor.userId,
    }),
    patientProfile: r.one.patient({
      from: r.user.id,
      to: r.patient.userId,
    }),
  },
  session: {
    user: r.one.user({
      from: r.session.userId,
      to: r.user.id,
    }),
    refreshFamilies: r.many.refreshFamily({
      from: r.session.id,
      to: r.refreshFamily.sessionId,
    }),
  },
  refreshFamily: {
    user: r.one.user({
      from: r.refreshFamily.userId,
      to: r.user.id,
    }),
    session: r.one.session({
      from: r.refreshFamily.sessionId,
      to: r.session.id,
    }),
    tokens: r.many.refreshToken({
      from: r.refreshFamily.id,
      to: r.refreshToken.familyId,
    }),
  },
  refreshToken: {
    family: r.one.refreshFamily({
      from: r.refreshToken.familyId,
      to: r.refreshFamily.id,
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
    address: r.one.address({
      from: r.hospital.addressId,
      to: r.address.id,
      alias: 'hospitalPrimaryAddress',
    }),
    addresses: r.many.address({
      from: r.hospital.id,
      to: r.address.hospitalId,
      alias: 'hospitalAddresses',
    }),
    departments: r.many.department({
      from: r.hospital.id,
      to: r.department.hospitalId,
    }),
    doctors: r.many.doctor({
      from: r.hospital.id,
      to: r.doctor.hospitalId,
    }),
    patientProfiles: r.many.patient({
      from: r.hospital.id,
      to: r.patient.hospitalId,
    }),
    patients: r.many.user({
      from: r.hospital.id,
      to: r.user.hospitalId,
    }),
  },
}));
