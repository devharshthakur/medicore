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
    attachments: r.many.medicalRecordAttachment({
      from: r.medicalRecord.id,
      to: r.medicalRecordAttachment.recordId,
    }),
    clinicalUpdatedBy: r.one.user({
      from: r.medicalRecord.clinicalUpdatedById,
      to: r.user.id,
      alias: 'clinicalUpdaters',
      optional: true,
    }),
  },
  medicalRecordAttachment: {
    hospital: r.one.hospital({
      from: r.medicalRecordAttachment.hospitalId,
      to: r.hospital.id,
    }),
    record: r.one.medicalRecord({
      from: r.medicalRecordAttachment.recordId,
      to: r.medicalRecord.id,
    }),
    uploadedBy: r.one.user({
      from: r.medicalRecordAttachment.uploadedById,
      to: r.user.id,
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
  medicine: {
    hospital: r.one.hospital({
      from: r.medicine.hospitalId,
      to: r.hospital.id,
    }),
    batches: r.many.medicineBatch({
      from: r.medicine.id,
      to: r.medicineBatch.medicineId,
    }),
  },
  medicineBatch: {
    hospital: r.one.hospital({
      from: r.medicineBatch.hospitalId,
      to: r.hospital.id,
    }),
    medicine: r.one.medicine({
      from: r.medicineBatch.medicineId,
      to: r.medicine.id,
    }),
  },
  prescription: {
    hospital: r.one.hospital({
      from: r.prescription.hospitalId,
      to: r.hospital.id,
    }),
    record: r.one.medicalRecord({
      from: r.prescription.recordId,
      to: r.medicalRecord.id,
    }),
    doctor: r.one.doctor({
      from: r.prescription.doctorId,
      to: r.doctor.id,
    }),
    patient: r.one.patient({
      from: r.prescription.patientId,
      to: r.patient.id,
    }),
    items: r.many.prescriptionItem({
      from: r.prescription.id,
      to: r.prescriptionItem.prescriptionId,
    }),
    allocations: r.many.dispensingAllocation({
      from: r.prescription.id,
      to: r.dispensingAllocation.prescriptionId,
    }),
  },
  prescriptionItem: {
    hospital: r.one.hospital({
      from: r.prescriptionItem.hospitalId,
      to: r.hospital.id,
    }),
    prescription: r.one.prescription({
      from: r.prescriptionItem.prescriptionId,
      to: r.prescription.id,
    }),
    medicine: r.one.medicine({
      from: r.prescriptionItem.medicineId,
      to: r.medicine.id,
    }),
  },
  notification: {
    hospital: r.one.hospital({
      from: r.notification.hospitalId,
      to: r.hospital.id,
      optional: true,
    }),
    recipient: r.one.user({
      from: r.notification.recipientId,
      to: r.user.id,
    }),
  },
  insuranceClaim: {
    hospital: r.one.hospital({
      from: r.insuranceClaim.hospitalId,
      to: r.hospital.id,
    }),
    invoice: r.one.invoice({
      from: r.insuranceClaim.invoiceId,
      to: r.invoice.id,
    }),
  },
  hospitalRoom: {
    hospital: r.one.hospital({
      from: r.hospitalRoom.hospitalId,
      to: r.hospital.id,
    }),
    department: r.one.department({
      from: r.hospitalRoom.departmentId,
      to: r.department.id,
      optional: true,
    }),
    beds: r.many.hospitalBed({
      from: r.hospitalRoom.id,
      to: r.hospitalBed.roomId,
    }),
  },
  hospitalBed: {
    hospital: r.one.hospital({
      from: r.hospitalBed.hospitalId,
      to: r.hospital.id,
    }),
    room: r.one.hospitalRoom({
      from: r.hospitalBed.roomId,
      to: r.hospitalRoom.id,
    }),
    assignments: r.many.bedAssignment({
      from: r.hospitalBed.id,
      to: r.bedAssignment.bedId,
    }),
  },
  bedAssignment: {
    hospital: r.one.hospital({
      from: r.bedAssignment.hospitalId,
      to: r.hospital.id,
    }),
    bed: r.one.hospitalBed({
      from: r.bedAssignment.bedId,
      to: r.hospitalBed.id,
    }),
    patient: r.one.patient({
      from: r.bedAssignment.patientId,
      to: r.patient.id,
    }),
  },
  labTest: {
    hospital: r.one.hospital({
      from: r.labTest.hospitalId,
      to: r.hospital.id,
    }),
  },
  labOrder: {
    hospital: r.one.hospital({
      from: r.labOrder.hospitalId,
      to: r.hospital.id,
    }),
    record: r.one.medicalRecord({
      from: r.labOrder.recordId,
      to: r.medicalRecord.id,
    }),
    patient: r.one.patient({
      from: r.labOrder.patientId,
      to: r.patient.id,
    }),
    doctor: r.one.doctor({
      from: r.labOrder.doctorId,
      to: r.doctor.id,
    }),
    items: r.many.labOrderItem({
      from: r.labOrder.id,
      to: r.labOrderItem.orderId,
    }),
  },
  labOrderItem: {
    hospital: r.one.hospital({
      from: r.labOrderItem.hospitalId,
      to: r.hospital.id,
    }),
    order: r.one.labOrder({
      from: r.labOrderItem.orderId,
      to: r.labOrder.id,
    }),
    test: r.one.labTest({
      from: r.labOrderItem.testId,
      to: r.labTest.id,
    }),
  },
  dispensingAllocation: {
    hospital: r.one.hospital({
      from: r.dispensingAllocation.hospitalId,
      to: r.hospital.id,
    }),
    prescription: r.one.prescription({
      from: r.dispensingAllocation.prescriptionId,
      to: r.prescription.id,
    }),
    batch: r.one.medicineBatch({
      from: r.dispensingAllocation.batchId,
      to: r.medicineBatch.id,
    }),
  },
}));
