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
| `GET /api/invitations` | Super Admin, Hospital Admin, Receptionist | Email verified. Lists invitations matching the caller's allowed invitee roles. Non-Super-Admin callers are locked to their own hospital; Super Admin may filter by `hospitalId`. |
| `POST /api/invitations` | Super Admin, Hospital Admin, Receptionist | Email verified. Inviter matrix: Super Admin invites Hospital Admins, Hospital Admin invites non-admin staff, Receptionist invites patients. Non-Super-Admin inviters are locked to their own hospital. |
| `POST /api/invitations/accept` | Public | Requires a valid single-use invitation token; ignores caller-supplied role or hospital. |
| `GET /api/users` | Super Admin, Hospital Admin | Email verified. Hospital Admin lists accounts in their own hospital only; Super Admin lists across hospitals and may filter by `hospitalId` and `role`. |
| `GET /api/users/:id` | Self, Super Admin, Hospital Admin | Self reads own profile. Hospital Admin reads only their own hospital (cross-hospital IDs return 403). Super Admin reads across hospitals. |
| `PATCH /api/users/:id/role` | Hospital Admin | Target must be non-admin staff in the inviter's hospital. New role must also be non-admin staff. No self, patient, Hospital Admin, or Super Admin targets. |
| `POST /api/users/:id/deactivate` | Hospital Admin (staff), Super Admin (Hospital Admins) | Hospital Admin deactivates their own non-admin staff. Super Admin deactivates Hospital Admins. Nobody deactivates themselves, patients, or Super Admins. Reactivation is not implemented. |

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

Tokens, passwords, and OTPs never reach the audit log. Invitation tokens are sent only by email.

## Error shape

Authorization failures use one shape everywhere: `401` with `Unauthorized` for missing or invalid credentials, and `403` with `Forbidden` (or the specific rule message) for role, scope, and ownership violations. Validation failures return `400`; missing records return `404`; state conflicts return `409`.
