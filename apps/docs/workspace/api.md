# API: `@medcore/api`

The API is a Nitro 3 server built on H3 v2. It handles HTTP routes, Better Auth integration, and database access through `@medcore/db`.

Hospital and invitation routes adapt HTTP requests to the shared `@medcore/organization` services. The API keeps request validation, trusted-origin checks, access-token authentication, tenant-scope checks, response contracts, and request audit metadata at the HTTP boundary.

## Routes

Routes live in `server/api/`. File names map to URL paths; for example, `server/api/users/[id].get.ts` serves `GET /api/users/:id`.

| Route                | Purpose                      |
| -------------------- | ---------------------------- |
| `GET /api/hello`     | Sample route                 |
| `GET /api/db/health` | Checks database connectivity |
| `/api/auth/**`       | Better Auth handler and MedCore session routes |
| `/api/hospitals/:id/departments/**` | Hospital clinical department management |
| `/api/doctors/**`    | Doctor profiles, candidates, and repeating weekly availability |
| `/api/patients/**`   | Patient profiles, candidates, and patient self-service (`/api/patients/me`) |
| `/api/appointments/**` | Slot discovery, booking, listing, status transitions, and encounter start |
| `/api/medical-records/**` | Encounter records and append-only clinical notes |
| `/api/billing/**`    | Visit list and suggested charges for staff billing |
| `/api/invoices/**`   | Invoices: create draft, edit charges, finalize, pay cash, receipt PDF |
| `/api/medicines/**`  | Pharmacy inventory and batches |
| `/api/prescriptions/**` | Prescriptions: issue, verify, dispense (FIFO), signed PDF |
| `/api/lab-tests/**`  | Lab test catalogue with reference ranges |
| `/api/lab-orders/**` | Lab orders: receive, result, report upload, approve/reject |
| `/api/rooms/**`, `/api/beds/**` | Rooms, beds, admissions and discharges |
| `/api/claims/**`     | Insurance claims: file, list, approve/reject |
| `/api/notifications/**` | Own notifications: list, mark read |
| `/api/analytics/**`  | Hospital analytics overview (admin/accountant) |
| `/api/audit/**`      | Recent audit activity (admin) |
| `/api/search/**`     | Global staff search across patients, doctors, medicines |

Nitro has no auto-imports. Import `defineHandler` from `nitro`, H3 helpers from `nitro/h3`, and local utilities explicitly.

### Appointments

All routes require verified authentication. Mutations also require a trusted origin.

- `GET /api/appointments/slots` accepts `hospitalId`, `doctorId`, `departmentId`, `date` (`YYYY-MM-DD`), and optional `patientId`. It returns `{ timeZone, slots }`, with UTC `startsAt` and `endsAt` instants. Receptionists should supply `patientId` to exclude that patient's conflicts.
- `POST /api/appointments` accepts those fields plus local `time` (`HH:mm`), optional `isEmergency`, and emergency `durationMinutes`. Receptionists must supply `patientId`; patients book for themselves. It returns `{ appointment }`. An unavailable or conflicting time returns `409 SLOT_UNAVAILABLE`.
- `GET /api/appointments` returns `{ appointments }` scoped to the caller's hospital and role.
- `PATCH /api/appointments/:id/status` accepts `{ status }` and returns `{ appointment }`.

Normal bookings must match current doctor availability. Emergency bookings are receptionist-only and bypass availability, but still reject doctor and patient conflicts. Past, invalid, ambiguous, and nonexistent local times are rejected. Active bookings block overlapping bookings for either doctor or patient. Schedule changes do not change existing appointments.

Normal progression is `pending` → `confirmed` → `in_progress` → `completed`. Any active status may become `cancelled` or `no_show`. Patients may only cancel their own pending or confirmed appointment before its start. Upcoming active appointments prevent archiving the doctor or patient. Booking and status changes produce transactional audit entries and notifications; reminders are sent by the scheduler.

Hospitals require a named time zone at creation. Existing hospitals were backfilled to `Asia/Kolkata` by the appointment migration. Authorized administrators can change the time zone with `PATCH /api/hospitals/:id/time-zone`, body `{ timeZone }`. Existing appointment UTC instants remain unchanged.

### Medical records

All routes require verified authentication. Mutations also require a trusted origin, and every response sets `cache-control: no-store`.

- `POST /api/appointments/:id/encounter` starts the assigned doctor's encounter for a confirmed appointment. It creates the appointment's medical record and moves the appointment to `in_progress` in one transaction. Only the assigned doctor may call it; reception no longer moves appointments to `in_progress`. It returns `{ appointment }`.
- `GET /api/medical-records/:id` returns `{ patientId, records }` for a patient ID. Records include the appointment instant and status, the doctor's name, and the decrypted entries in creation order. Doctors and nurses read their own hospital's records; patients read only their own records. Anything else returns 404.
- `POST /api/medical-records/:id/entries` appends a note to a record. The assigned doctor may add notes only while the appointment is `in_progress`. The body is `{ content }` (1–10000 characters). It returns `{ entry }` with `201`.

Records and entries are append-only: no route edits or deletes them, and database foreign keys use `ON DELETE RESTRICT`. One medical record exists per appointment. Note text is encrypted at rest with AES-256-GCM under `EMR_ENCRYPTION_KEY`; the audit log records the record and entry IDs but never the note text. Changing the key makes existing notes unreadable.

### Visit invoicing

All routes require verified authentication. Mutations also require a trusted origin, and every response sets `cache-control: no-store`.

- `GET /api/billing/visits` returns `{ visits }` for the caller's hospital: in-progress and completed visits plus any visit that already has an invoice. Receptionists and accountants only.
- `POST /api/invoices` accepts `{ appointmentId }` and creates an empty draft invoice for an in-progress or completed visit. It returns `{ invoice }` with `201`. A visit has at most one invoice; a second attempt returns `409 CONFLICT`, and cancelled or no-show visits are rejected.
- `GET /api/invoices` returns `{ invoices }` with items, newest visit first. Staff see their hospital's drafts and finalized invoices and may filter with `patientId`. Patients see only their own finalized and paid invoices.
- `GET /api/invoices/:id` returns `{ invoice }`. Staff scope to their hospital; patients see only their own finalized and paid invoices. Anything else returns 404.
- `PUT /api/invoices/:id` replaces the charge lines with `{ items }`, each `{ description, quantity, unitPriceMinor }`, and returns `{ invoice }`. Draft only. The server recomputes line amounts and the total in paise; cancelled or no-show visits are read-only.
- `POST /api/invoices/:id/finalize` locks a draft after the visit is `completed` and returns `{ invoice }`. Finalization requires at least one charge, snapshots the total, and is irreversible. Finalized invoices cannot be edited.
- `POST /api/invoices/:id/cash-payment` records full cash payment at the counter for a finalized invoice with a positive total and returns `{ invoice }` with status `paid`, `paidAt`, and `receiptSentAt`. Only receptionists and accountants in the invoice's hospital may call it. Draft, already-paid, and zero-total invoices return `409`. The payment is saved before the receipt email is attempted; when email delivery fails, the invoice stays paid with `receiptSentAt` null.
- `POST /api/invoices/:id/resend-receipt` retries the receipt email for a paid invoice whose `receiptSentAt` is null and returns `{ invoice }`. It never records another payment. Already-sent receipts return `409`; a failed delivery returns `502` and leaves the invoice paid.

Invoices store `totalMinor` in paise with currency `INR`; there is no per-hospital currency setting yet. Finalized invoices become visible to the patient immediately. A finalized invoice with a zero total needs no payment and shows as "No payment due"; a positive finalized invoice shows as awaiting payment until staff record cash receipt, after which it shows as paid. Cash at the counter is the only payment method (no payment gateway by project decision). Line items carry a `sourceType` (`manual`, `consultation`, `lab`, `pharmacy`, `room`) and optional `sourceId`. `GET /api/billing/visits/:appointmentId/charges` suggests consultation, approved-lab, dispensed-pharmacy, and room charges for a visit; staff add them to the draft explicitly. `GET /api/invoices/:id/receipt.pdf` renders the invoice as a PDF for staff and the owning patient.

### Clinical modules

- `PATCH /api/medical-records/:id/clinical` updates structured encounter details: vitals (BMI is computed), chief complaint, ICD-10 diagnosis code, treatment plan, allergies, adverse reactions, medication history, family history flags, and vaccinations. The assigned doctor may edit during the encounter; nurses may record vitals while the appointment is confirmed or in progress. Sensitive text fields are encrypted at rest with the same AES-256-GCM key as notes.
- `POST|GET /api/medical-records/:id/attachments[/:attachmentId]` stores scanned documents and images (PDF/PNG/JPEG/WebP, max 20 MB) in S3-compatible object storage (`OBJECT_STORAGE_*`, MinIO locally). Medical records stay append-only.
- Prescriptions: `POST /api/medical-records/:id/prescriptions` (assigned doctor, during encounter), `POST /api/doctors/me/signature` stores the doctor signature image, `GET /api/prescriptions/:id/pdf` renders the signed PDF. Pharmacists verify (`POST /api/prescriptions/:id/verify`) and dispense (`POST /api/prescriptions/:id/dispense`); dispensing consumes the oldest in-date batch first (FIFO) and fails when in-date stock is insufficient. Expired batches are never dispensed. Stock at or below a medicine's reorder level flags low stock.
- Lab: `POST /api/medical-records/:id/lab-orders` (doctor), then receive (`POST /api/lab-orders/:id/receive`), enter structured results (`POST /api/lab-orders/:id/result`, out-of-range values flagged against sex-specific reference ranges), optionally attach a report file (`POST|GET /api/lab-orders/:id/report`), and approve or reject (`POST /api/lab-orders/:id/approve|reject`). The approver cannot be the person who entered the result (hospital admins excepted). Patients see only approved orders.
- Rooms and beds: `GET|POST /api/rooms`, `PATCH /api/rooms/:id`, `POST /api/rooms/:id/beds`, `GET /api/beds`, `POST /api/beds/:id/admit|discharge`. A bed or patient can have only one active assignment; bed status follows assignment state.

### Insurance claims

Accountants file claims against finalized invoices (`POST /api/invoices/:id/claims`, claimed amount cannot exceed the invoice total), list them (`GET /api/claims`), and decide them (`PATCH /api/claims/:id` with `approved`/`rejected` and an approved amount). Decisions are final.

### Notifications and jobs

Domain events (appointment booking/status, lab approval, prescription dispensing, invoice finalization/payment, low stock) create in-app notifications and attempt an email per recipient without blocking the primary flow; failures are recorded on the notification row. `GET /api/notifications` lists the caller's notifications with an unread count (the web UI polls every 30 seconds); `PATCH /api/notifications/:id` and `POST /api/notifications/read-all` mark them read. A single-process scheduler scans every minute for appointment reminders (24 hours and 1 hour before, deduplicated per appointment) and once per day for medicine batches expiring within 30 days. Email uses `SMTP_URL` when set, otherwise the local Mailpit inbox.

### Analytics, audit, and search

`GET /api/analytics/overview?from=&to=` (hospital admin, accountant, super admin with `hospitalId`) returns today's KPIs and per-day revenue (paid invoices), appointment volume, and new-patient series. `GET /api/audit` returns recent audit entries for admins. `GET /api/search?q=` returns up to six matching patients, doctors, and medicines for staff roles, scoped to the caller's hospital.

### Session management

These routes require a valid MedCore access cookie or bearer token and a verified email. Mutating requests also use the existing trusted-origin check.

- `GET /api/auth/sessions` lists the caller's active sessions. Each entry contains an opaque `id`, creation and expiry times, IP address, user agent, and `current` flag. It never contains session or refresh tokens.
- `DELETE /api/auth/sessions/:id` revokes one of the caller's sessions. Unknown IDs and IDs owned by another user return 404.
- `DELETE /api/auth/sessions` revokes all of the caller's sessions, including the current session.

Both delete routes return `{ "ok": true }`. Deleting the current session clears the MedCore access and refresh cookies. The Better Auth session cookie can remain in the browser, but its deleted session is no longer valid. Deleting a session cascades to its refresh family and refresh tokens; access tokens are checked against the session on every authenticated request.

The Better Auth `GET /api/auth/list-sessions` endpoint is disabled because its response can expose session tokens. Use the MedCore list instead. Existing Better Auth revocation routes remain available.

## Commands

Run from the repository root:

| Command                           | Purpose                           |
| --------------------------------- | --------------------------------- |
| `vp run '@medcore/api#dev'`       | Start the API in development mode |
| `vp run '@medcore/api#build'`     | Build the server into `.output/`  |
| `vp run '@medcore/api#preview'`   | Build and run a local preview     |
| `vp run '@medcore/api#start'`     | Run the built server              |
| `vp run '@medcore/api#lint'`      | Lint the package                  |
| `vp run '@medcore/api#typecheck'` | Type-check with TypeScript        |

For the full local stack, run `vp run dev` from the repository root. See [local development setup](../guide/setup.md).

## Configuration

The API launcher reads `API_PORT` from the root `.env` (default `8000`). Authentication uses `BETTER_AUTH_URL` and `BETTER_AUTH_SECRET`; database access uses `DATABASE_URL`; medical record notes use `EMR_ENCRYPTION_KEY`; attachments, lab reports, and signatures use `OBJECT_STORAGE_*`; real email uses `SMTP_URL` when set (otherwise the local Mailpit inbox).

See [Environment variables](../reference/environment.md) for the values and validation rules.

## Package README

The package-level `apps/api/README.md` is a short entry point for contributors browsing the source tree.
