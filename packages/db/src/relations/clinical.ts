import { defineRelationsPart } from 'drizzle-orm';

import * as schema from '../schema';

export const clinicalRelations = defineRelationsPart(schema, (r) => ({
  appointment: {
    hospital: r.one.hospital({
      from: r.appointment.hospitalId,
      to: r.hospital.id,
    }),
    patient: r.one.patient({
      from: r.appointment.patientId,
      to: r.patient.id,
    }),
    doctor: r.one.doctor({
      from: r.appointment.doctorId,
      to: r.doctor.id,
    }),
    department: r.one.department({
      from: r.appointment.departmentId,
      to: r.department.id,
    }),
  },
  address: {
    hospital: r.one.hospital({
      from: r.address.hospitalId,
      to: r.hospital.id,
      alias: 'hospitalAddresses',
    }),
    patients: r.many.patient({
      from: r.address.id,
      to: r.patient.addressId,
    }),
  },
  department: {
    hospital: r.one.hospital({
      from: r.department.hospitalId,
      to: r.hospital.id,
    }),
    doctorLinks: r.many.doctorDepartment({
      from: r.department.id,
      to: r.doctorDepartment.departmentId,
    }),
    doctors: r.many.doctor({
      from: r.department.id.through(r.doctorDepartment.departmentId),
      to: r.doctor.id.through(r.doctorDepartment.doctorId),
    }),
    availabilities: r.many.doctorAvailability({
      from: r.department.id,
      to: r.doctorAvailability.departmentId,
    }),
  },
  doctor: {
    user: r.one.user({
      from: r.doctor.userId,
      to: r.user.id,
    }),
    hospital: r.one.hospital({
      from: r.doctor.hospitalId,
      to: r.hospital.id,
    }),
    departmentLinks: r.many.doctorDepartment({
      from: r.doctor.id,
      to: r.doctorDepartment.doctorId,
    }),
    departments: r.many.department({
      from: r.doctor.id.through(r.doctorDepartment.doctorId),
      to: r.department.id.through(r.doctorDepartment.departmentId),
    }),
    availabilities: r.many.doctorAvailability({
      from: r.doctor.id,
      to: r.doctorAvailability.doctorId,
    }),
  },
  doctorDepartment: {
    hospital: r.one.hospital({
      from: r.doctorDepartment.hospitalId,
      to: r.hospital.id,
    }),
    doctor: r.one.doctor({
      from: r.doctorDepartment.doctorId,
      to: r.doctor.id,
    }),
    department: r.one.department({
      from: r.doctorDepartment.departmentId,
      to: r.department.id,
    }),
  },
  doctorAvailability: {
    hospital: r.one.hospital({
      from: r.doctorAvailability.hospitalId,
      to: r.hospital.id,
    }),
    doctor: r.one.doctor({
      from: r.doctorAvailability.doctorId,
      to: r.doctor.id,
    }),
    department: r.one.department({
      from: r.doctorAvailability.departmentId,
      to: r.department.id,
    }),
  },
  patient: {
    user: r.one.user({
      from: r.patient.userId,
      to: r.user.id,
    }),
    hospital: r.one.hospital({
      from: r.patient.hospitalId,
      to: r.hospital.id,
    }),
    address: r.one.address({
      from: r.patient.addressId,
      to: r.address.id,
    }),
  },
  medicalRecord: {
    hospital: r.one.hospital({
      from: r.medicalRecord.hospitalId,
      to: r.hospital.id,
    }),
    appointment: r.one.appointment({
      from: r.medicalRecord.appointmentId,
      to: r.appointment.id,
    }),
    patient: r.one.patient({
      from: r.medicalRecord.patientId,
      to: r.patient.id,
    }),
    doctor: r.one.doctor({
      from: r.medicalRecord.doctorId,
      to: r.doctor.id,
    }),
    entries: r.many.medicalRecordEntry({
      from: r.medicalRecord.id,
      to: r.medicalRecordEntry.recordId,
    }),
  },
  medicalRecordEntry: {
    hospital: r.one.hospital({
      from: r.medicalRecordEntry.hospitalId,
      to: r.hospital.id,
    }),
    record: r.one.medicalRecord({
      from: r.medicalRecordEntry.recordId,
      to: r.medicalRecord.id,
    }),
    author: r.one.user({
      from: r.medicalRecordEntry.authorId,
      to: r.user.id,
    }),
  },
  invoice: {
    hospital: r.one.hospital({
      from: r.invoice.hospitalId,
      to: r.hospital.id,
    }),
    appointment: r.one.appointment({
      from: r.invoice.appointmentId,
      to: r.appointment.id,
    }),
    patient: r.one.patient({
      from: r.invoice.patientId,
      to: r.patient.id,
    }),
    items: r.many.invoiceItem({
      from: r.invoice.id,
      to: r.invoiceItem.invoiceId,
    }),
  },
  invoiceItem: {
    hospital: r.one.hospital({
      from: r.invoiceItem.hospitalId,
      to: r.hospital.id,
    }),
    invoice: r.one.invoice({
      from: r.invoiceItem.invoiceId,
      to: r.invoice.id,
    }),
  },
}));
