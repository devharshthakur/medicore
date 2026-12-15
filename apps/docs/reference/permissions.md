# Permissions and authorization

Server-side authorization is authoritative. Client navigation and hidden buttons are usability support only; every endpoint re-checks the caller on the server.

The source of truth for role gates is `apps/api/server/utils/permissions.ts`. Its `ENDPOINT_ROLES` matrix maps each protected action to the roles that may call it, and `requirePermission` rejects every other role with the same error. The table below mirrors that matrix and adds the ownership rules enforced next to it.

## Application endpoints

| Endpoint | Roles | Ownership and scope rules |
| --- | --- | --- |
| `GET /api/hello`, `GET /api/db/health` | Public | Sample routes; no tenant data. |
| `GET /api/hospitals` | Public | Returns verified hospital IDs and names only. |
| `GET /api/admin/hospitals` | Super Admin | Email verified. Lists all hospitals across `pending`, `verified`, and `suspended` statuses. |
| `POST /api/hospitals` | Super Admin | Email verified. Creates a pending hospital. |
| `POST /api/hospitals/:id/verify` | Super Admin | Email verified. Suspended hospitals cannot be verified. |
| `PATCH /api/hospitals/:id/time-zone` | Super Admin, Hospital Admin | Hospital Admin scoped to own hospital. Existing appointment instants do not change. |
| `GET /api/invitations` | Super Admin, Hospital Admin, Receptionist | Email verified. Lists invitations matching the caller's allowed invitee roles. Non-Super-Admin callers are locked to their own hospital; Super Admin may filter by `hospitalId`. |
| `POST /api/invitations` | Super Admin, Hospital Admin, Receptionist | Email verified. Inviter matrix: Super Admin invites Hospital Admins, Hospital Admin invites non-admin staff, Receptionist invites patients. Non-Super-Admin inviters are locked to their own hospital. |
| `POST /api/invitations/accept` | Public | Requires a valid single-use invitation token; ignores caller-supplied role or hospital. |
| `GET /api/users` | Super Admin, Hospital Admin | Email verified. Hospital Admin lists accounts in their own hospital only; Super Admin lists across hospitals and may filter by `hospitalId` and `role`. |
| `GET /api/users/:id` | Self, Super Admin, Hospital Admin | Self reads own profile. Hospital Admin reads only their own hospital (cross-hospital IDs return 403). Super Admin reads across hospitals. |
| `PATCH /api/users/:id/role` | Hospital Admin | Target must be non-admin staff in the inviter's hospital. New role must also be non-admin staff. No self, patient, Hospital Admin, or Super Admin targets. |
| `POST /api/users/:id/deactivate` | Hospital Admin (staff), Super Admin (Hospital Admins) | Hospital Admin deactivates their own non-admin staff. Super Admin deactivates Hospital Admins. Nobody deactivates themselves, patients, or Super Admins. Reactivation is not implemented. |
| `GET /api/hospitals/:id/departments` | All verified roles | Non-Super-Admin callers must match their own hospital (`403` on mismatch). Supports `activeOnly` and `search`. |
| `POST /api/hospitals/:id/departments` | Super Admin, Hospital Admin | Hospital Admin scoped to own hospital. Enforces unique department name per hospital (`409 DEPARTMENT_NAME_TAKEN`). |
| `PATCH /api/hospitals/:id/departments/:departmentId` | Super Admin, Hospital Admin | Hospital Admin scoped to own hospital. Updates department details or active status. |
| `GET /api/doctors` | All verified roles | Non-Super-Admin callers locked to own hospital (`403` on cross-hospital `hospitalId`). Filters by `departmentId`, `specialisation`, `search`. Excludes soft-deleted doctors. |
| `GET /api/doctors/candidates` | Super Admin, Hospital Admin | Lists active `doctor`-role users without a doctor profile, scoped to caller's hospital unless Super Admin. |
| `POST /api/doctors` | Super Admin, Hospital Admin | Creates a 1:1 doctor profile for an active hospital `doctor` user with at least one active department in the same hospital. |
| `GET /api/doctors/:id` | All verified roles | Returns active doctor profile with departments and weekly availability (`404` for cross-hospital or archived doctors). |
| `PATCH /api/doctors/:id` | Super Admin, Hospital Admin | Updates doctor credentials and department assignments; removes availability rules tied to unassigned departments. |
| `DELETE /api/doctors/:id` | Super Admin, Hospital Admin | Soft-deletes the doctor profile (`deletedAt`); blocked by upcoming active appointments. |
| `GET /api/doctors/:id/availability` | All verified roles | Returns weekly availability rules for the doctor within tenant scope. |
| `PUT /api/doctors/:id/availability` | Super Admin, Hospital Admin, Doctor (own profile only) | Atomically replaces weekly availability rules; rejects non-assigned departments, invalid ranges, and active same-day overlaps (`409 AVAILABILITY_OVERLAP`). |
| `GET /api/patients` | Super Admin, Hospital Admin, Receptionist, Doctor, Nurse | Non-Super-Admin callers locked to own hospital. Supports `search` across name, email, MRN, and phone. Excludes soft-deleted patients. |
| `GET /api/patients/candidates` | Super Admin, Hospital Admin, Receptionist | Lists active `patient`-role users without a patient profile, scoped to caller's hospital unless Super Admin. |
| `POST /api/patients` | Super Admin, Hospital Admin, Receptionist | Creates a 1:1 patient profile for an active hospital `patient` user; auto-generates MRN (`MRN-XXXXXXXX`) when omitted and stores optional hospital-scoped address. |
| `GET /api/patients/:id` | Super Admin, Hospital Admin, Receptionist, Doctor, Nurse | Returns active patient profile with address (`404` for cross-hospital or archived patients). |
| `PATCH /api/patients/:id` | Super Admin, Hospital Admin, Receptionist | Updates patient demographics, MRN, emergency contact, and optional address (`null` clears address). |
| `DELETE /api/patients/:id` | Super Admin, Hospital Admin | Soft-deletes the patient profile (`deletedAt`); blocked by upcoming active appointments. |
| `GET /api/patients/me` | Patient | Returns the caller's own active patient profile (`{ patient: null }` if not created yet). |
| `PUT /api/patients/me` | Patient | Self-service upsert of the caller's own patient profile and optional address. |
| `GET /api/appointments/slots` | Patient, Receptionist | Own hospital. Patients use their own profile; receptionists may specify a patient to exclude conflicts. |
| `POST /api/appointments` | Patient, Receptionist | Own hospital. Patients book for themselves; receptionists must identify a patient and alone may book emergencies. |
| `GET /api/appointments` | Patient, Receptionist, Doctor | Patients see their own appointments, doctors see their own, and receptionists see their hospital's appointments. |
| `PATCH /api/appointments/:id/status` | Patient, Receptionist, Doctor | Receptionists manage their hospital; doctors manage their own appointments. Patients may only cancel their own pending or confirmed appointment before it starts. No role moves an appointment to `in_progress` here. |
| `POST /api/appointments/:id/encounter` | Doctor (assigned only) | Own hospital. Requires a `confirmed` appointment and creates its medical record while moving the appointment to `in_progress`. |
| `GET /api/medical-records/:id` | Doctor, Nurse, Patient | Doctors and nurses read records in their own hospital; patients read only their own. An ID outside that scope returns 404. Responses are never cached. |
| `POST /api/medical-records/:id/entries` | Doctor (assigned only) | Appends an encrypted note while the appointment is `in_progress`. Notes are never edited or deleted. |
| `GET /api/billing/visits` | Receptionist, Accountant | Own hospital. Lists in-progress and completed visits plus any visit with an invoice. |
| `GET /api/invoices` | Receptionist, Accountant, Patient | Staff see their hospital's drafts and finalized invoices; patients see only their own finalized and paid invoices. |
| `GET /api/invoices/:id` | Receptionist, Accountant, Patient | Staff scoped to their hospital; patients only their own finalized and paid invoices. Out-of-scope IDs return 404. |
| `POST /api/invoices` | Receptionist, Accountant | Own hospital. In-progress or completed visit only; one invoice per appointment; cancelled and no-show visits are rejected. |
| `PUT /api/invoices/:id` | Receptionist, Accountant | Own hospital. Draft invoices only; the server recomputes totals in paise. Cancelled and no-show visits are read-only. |
| `POST /api/invoices/:id/finalize` | Receptionist, Accountant | Own hospital. Completed visits only, at least one charge, draft only. Finalization is irreversible. |
| `POST /api/invoices/:id/cash-payment` | Receptionist, Accountant | Own hospital. Finalized invoices with a positive total only; records who received the cash and when. Draft, paid, and zero-total invoices return `409`. |
| `POST /api/invoices/:id/resend-receipt` | Receptionist, Accountant | Own hospital. Paid invoices whose receipt has not been sent only; retries email delivery without recording another payment. |

| `PATCH /api/medical-records/:id/clinical` | Doctor (assigned), Nurse | Own hospital. Doctor edits during the encounter; nurse records vitals while confirmed/in progress. Sensitive fields encrypted. |
| `POST /api/medical-records/:id/attachments` | Doctor (assigned), Nurse | PDF/PNG/JPEG/WebP up to 20 MB in object storage. Same encounter-state rules as clinical updates. |
| `GET /api/medical-records/:id/attachments/:attachmentId` | Doctor, Nurse, Patient (own) | Own hospital / own record only. |
| `GET /api/medicines` | Pharmacist, Doctor, Hospital Admin, Nurse | Own hospital. Includes batches, in-date totals, low-stock and expiry flags. |
| `POST /api/medicines`, `PATCH /api/medicines/:id`, `POST /api/medicines/:id/batches` | Pharmacist, Hospital Admin | Own hospital. |
| `POST /api/medical-records/:id/prescriptions` | Doctor (assigned) | During the encounter only; medicines must be active in the hospital. |
| `GET /api/prescriptions`, `GET /api/prescriptions/:id` | Doctor (own), Pharmacist, Nurse, Hospital Admin, Patient (own) | Scoped by role as described in the API docs. |
| `POST /api/prescriptions/:id/verify`, `POST /api/prescriptions/:id/dispense` | Pharmacist | Own hospital. Dispensing is FIFO over in-date batches and fails on insufficient stock. |
| `GET /api/prescriptions/:id/pdf` | Doctor (assigned), Patient (own) | Signed PDF with hospital letterhead. |
| `POST /api/doctors/me/signature` | Doctor (own profile) | Image signature stored for prescription PDFs. |
| `GET /api/lab-tests` | Doctor, Lab Technician, Hospital Admin, Nurse | Own hospital catalogue. |
| `POST /api/lab-tests`, `PATCH /api/lab-tests/:id` | Lab Technician, Hospital Admin | Own hospital. |
| `POST /api/medical-records/:id/lab-orders` | Doctor (assigned) | During the encounter only. |
| `GET /api/lab-orders`, `GET /api/lab-orders/:id` | Doctor (own), Lab Technician, Hospital Admin, Nurse, Patient (own, approved only) | Patients never see unapproved results. |
| `POST /api/lab-orders/:id/receive` | Lab Technician, Hospital Admin | `ordered` → `sample_collected`. |
| `POST /api/lab-orders/:id/result` | Lab Technician | Results for every item; flags computed from reference ranges. |
| `POST /api/lab-orders/:id/report`, `GET /api/lab-orders/:id/report` | Lab Technician (upload); scoped readers (download) | Report file in object storage, attached before approval. |
| `POST /api/lab-orders/:id/approve`, `POST /api/lab-orders/:id/reject` | Lab Technician, Hospital Admin | Approver cannot be the result author (admins excepted). |
| `GET /api/rooms`, `GET /api/beds` | Hospital Admin, Nurse, Doctor, Receptionist | Own hospital. |
| `POST /api/rooms`, `PATCH /api/rooms/:id`, `POST /api/rooms/:id/beds` | Hospital Admin | Own hospital. |
| `POST /api/beds/:id/admit`, `POST /api/beds/:id/discharge` | Nurse, Hospital Admin | One active assignment per bed and per patient. |
| `GET /api/billing/visits/:appointmentId/charges` | Receptionist, Accountant | Suggested consultation/lab/pharmacy/room charges for a visit. |
| `GET /api/invoices/:id/receipt.pdf` | Receptionist, Accountant, Patient (own, finalized/paid) | Same scope as invoice read. |
| `POST /api/invoices/:id/claims`, `GET /api/claims`, `PATCH /api/claims/:id` | Accountant | Own hospital; claims only against finalized invoices. |
| `GET /api/notifications`, `PATCH /api/notifications/:id`, `POST /api/notifications/read-all` | Self-service | Callers only touch their own notifications. |
| `GET /api/analytics/overview` | Super Admin, Hospital Admin, Accountant | Hospital-scoped (super admin passes `hospitalId`). |
| `GET /api/audit` | Super Admin, Hospital Admin | Hospital-scoped activity log. |
| `GET /api/search` | All staff roles | Hospital-scoped patient/doctor/medicine search. |

`POST /api/auth/token`, `POST /api/auth/refresh`, `POST /api/auth/logout`, `GET /api/auth/me`, `GET /api/auth/sessions`, `DELETE /api/auth/sessions`, and `DELETE /api/auth/sessions/:id` are self-service: the caller may only touch their own session material. See [Authentication and onboarding](/reference/auth-onboarding).

## Better Auth-managed endpoints

`/api/auth/[...all]` serves Better Auth's own endpoints. These are the live mutating paths and how they are controlled:

| Endpoint | Access control |
| --- | --- |
| `POST /api/auth/sign-up/email` | Public patient self-signup. A database hook forces role `patient` and requires a verified hospital; other roles are rejected centrally. |
| `POST /api/auth/sign-in/email` | Credentials only. Deactivated accounts cannot open sessions. |
| `POST /api/auth/sign-out` | Own session only. Audited. |
| `POST /api/auth/update-user` | Own name and image only. Better Auth rejects `role` input with `400 FIELD_NOT_ALLOWED`; a database hook rejects `hospitalId` changes with 403. |
| `POST /api/auth/reset-password` | Single-use token only; revokes all sessions. |
| `POST /api/auth/email-otp/*` | Verification and reset OTPs. The OTP sign-in path can only create patient accounts under the same verified-hospital hook. |
| `/list-sessions`, `/revoke-session`, `/revoke-sessions`, `/revoke-other-sessions` | Disabled. MedCore-owned session routes replace them so every deletion is audited. |

Public role or hospital-scope assignment is rejected at two layers: Better Auth rejects `role` in `update-user` with `400 FIELD_NOT_ALLOWED`, and the `user.update.before` hook rejects any `hospitalId` change with 403. Role changes exist only through the audited `PATCH /api/users/:id/role` endpoint.

## Session invalidation on access changes

Role changes and deactivation run in one transaction: the user row is locked `FOR UPDATE`, the change is applied, and every session for that user is deleted. Refresh families cascade with the session rows. Access tokens are anchored to the session, and `authenticate` re-checks the session row and the `banned` flag on every request, so a revoked device fails immediately, not when its 15-minute token expires. The `session.create.before` hook rejects new sessions for deactivated accounts, so sign-in cannot restore access.

## Audit log

Every create, update, and delete of business or security state records actor, hospital, action, entity, IP, user agent, and timestamp in `audit_log`. Records are written inside the same transaction as the change when one exists. Audit actions:

| Action | Origin |
| --- | --- |
| `user.create`, `user.update` | Better Auth user hooks (signup, email verification, profile updates). |
| `user.bootstrap` | Super Admin bootstrap command. |
| `user.role-change`, `user.deactivate` | Staff management endpoints. |
| `auth.sign-in`, `auth.sign-out` | Better Auth session hooks. |
| `auth.password-reset` | Password reset completion. |
| `auth.replay-revoke` | Refresh-token replay detected; family revoked. |
| `auth.logout`, `auth.logout-all` | MedCore session routes (direct database deletes). |
| `hospital.create`, `hospital.verify` | Hospital endpoints. |
| `invitation.create`, `invitation.accept` | Invitation endpoints. |
| `department.create`, `department.update` | Department endpoints. |
| `doctor.create`, `doctor.update`, `doctor.delete`, `doctor.availability.replace` | Doctor and weekly availability endpoints. |
| `patient.create`, `patient.update`, `patient.delete`, `patient.self-create`, `patient.self-update` | Patient and self-service profile endpoints. |
| `hospital.time_zone.update`, `appointment.create`, `appointment.status.update` | Hospital time-zone and appointment endpoints. |
| `encounter.start`, `medical_record.entry.create` | Encounter start and note endpoints. Metadata holds record and entry IDs only. |
| `invoice.create`, `invoice.update`, `invoice.finalize`, `invoice.payment.record`, `invoice.receipt.send`, `invoice.receipt.resend` | Invoice endpoints. Metadata holds the appointment ID, item count, finalized total, or cash amount and method only. |

Tokens, passwords, and OTPs never reach the audit log. Invitation tokens are sent only by email.

## Error shape

Authorization failures use one shape everywhere: `401` with `Unauthorized` for missing or invalid credentials, and `403` with `Forbidden` (or the specific rule message) for role, scope, and ownership violations. Validation failures return `400`; missing records return `404`; state conflicts return `409`.
