# Authentication and onboarding

MedCore keeps Better Auth for sign-in, email verification, password recovery, and account management. Application access uses a separate short-lived token so a stolen browser session cookie cannot act as application access.

The `@medcore/organization` package owns the custom Better Auth organization plugin and shared hospital/invitation services. Nitro routes keep HTTP checks and contracts; see the [package ownership notes](../workspace/organization.md).

## Session model

| Credential | Lifetime | Storage | Purpose |
| --- | --- | --- | --- |
| Access token | 15 minutes | `medcore_access` HttpOnly cookie (or `Authorization: Bearer`) | Authorizes API requests. |
| Refresh token | At most 7 days from login | `medcore_refresh` HttpOnly cookie | Rotates the access token. Single use. |
| Better Auth session | 7 days, non-sliding | Better Auth session cookie | Anchors sign-in and account pages only. |

- Every refresh consumes the presented token and issues a replacement.
- Reusing a consumed refresh token revokes the whole device family.
- The seven-day limit is absolute: it is stored on the family and never extended by a refresh.
- Revoking one family signs out one device. Password reset deletes Better Auth sessions, which cascades to refresh families.
- Deploying the migration that adds the refresh tables deletes existing sessions, so every pre-existing login becomes invalid.
- The API re-checks the session row on every request. A revoked device fails immediately, not after the access token expires.

## Endpoints and permissions

| Endpoint | Permission |
| --- | --- |
| `POST /api/auth/token` | Signed-in, email-verified Better Auth session. Establishes access and refresh cookies. |
| `POST /api/auth/refresh` | Valid refresh cookie. Rotates the pair. |
| `POST /api/auth/logout` | Signed-in session. Revokes the device family and clears cookies. |
| `GET /api/auth/me` | Valid access token. Returns id, name, email, role, hospital ID and name, verification state. |
| `GET /api/hospitals` | Public. Verified hospital IDs and names only. |
| `GET /api/admin/hospitals` | Super Admin, email verified. Lists all hospitals across statuses for administration. |
| `POST /api/hospitals` | Super Admin, email verified. Creates an organization and a pending hospital. |
| `POST /api/hospitals/:id/verify` | Super Admin, email verified. Sets `verifiedAt`. |
| `GET /api/invitations` | Super Admin, Hospital Admin, Receptionist, email verified. Scoped to caller's allowed invitee roles and tenant. |
| `POST /api/invitations` | Super Admin (Hospital Admin), Hospital Admin (staff), Receptionist (patient), email verified and tenant scoped. |
| `POST /api/invitations/accept` | Public, with a valid single-use invitation token. |
| `GET /api/users` | Super Admin, Hospital Admin, email verified. Lists accounts in caller's tenant scope (or across hospitals for Super Admin). |

The public hospital picker is an explicit PRD exception for patient sign-up and still needs mentor review. Patients without email have no registration path yet.

## Invitation rules

- Invitations expire after 24 hours and are single use.
- An invitation is bound to its email, hospital, and role. Acceptance ignores caller-supplied role or hospital values.
- Existing accounts are rejected, including accounts in the same hospital.
- The hospital must be verified when the invitation is created and when it is accepted.
- Acceptance locks the invitation row, creates the user and credential account in one transaction, and marks the invitation accepted. Concurrent accepts cannot both succeed.
- The invited account still verifies its email with the existing 6-digit OTP before sign-in.
- The invitation link is `/auth/accept-invitation?token=...`. The web app validates the token on submit, displays error states for invalid, expired, used, or existing-account tokens, and routes accepted accounts to `/auth/verify-email`.

## Web onboarding and workspace screens

The Nuxt web app uses `GET /api/auth/me` (backed by TanStack Vue Query and automatic single-flight refresh on `401`) as the session source of truth and gates navigation and routes by role as a usability layer alongside server RBAC:

- `/dashboard` — Unified role-aware dashboard for all nine roles.
- `/admin/hospitals` — Super Admin hospital creation and verification.
- `/invitations` — Role-scoped invitation list and sending (Super Admin, Hospital Admin, Receptionist).
- `/admin/staff` — Staff directory with role updates (Hospital Admin) and account deactivation (Hospital Admin for non-admin staff, Super Admin for Hospital Admins).
- `/settings/sessions` — Active session list with single-device and sign-out-all revocation.

Inviter matrix:

| Inviter | Allowed roles |
| --- | --- |
| Super Admin | Hospital Admin |
| Hospital Admin | Doctor, Nurse, Receptionist, Lab Technician, Pharmacist, Accountant |
| Receptionist | Patient |

## Super Admin bootstrap

The first Super Admin exists only through an operator command:

```bash
vp run '@medcore/auth#bootstrap' -- --email admin@example.com --name "First Admin"
```

- The password comes from a hidden prompt or stdin. `BOOTSTRAP_SUPER_ADMIN_PASSWORD` is supported for automation; it is never an argument or log line.
- A `system_setting` guard row plus one transaction make the bootstrap succeed exactly once per database, even under concurrent attempts.
- The account starts unverified. Privileged endpoints require a verified email.
- If the verification email cannot be sent, the account exists and the message says how to resend it. The guard is not silently rolled back, because that would allow a second privileged account.
- There is no public privileged sign-up.

## Patient self-signup

Patient sign-up stays on the verified-hospital picker. The server validates the selected hospital in a Better Auth database hook, so a modified client cannot choose an unverified or suspended hospital, and the role is always `patient`.

## Local mail

Verification OTPs, reset links, and invitations go to the local Mailpit inbox (`MAIL_INBOX_URL`). Delivery fails closed when the inbox is unavailable. Production email delivery remains a deployment blocker. Invitation tokens are sent only in the email; API responses and audit records never contain them.

## Follow-ups

- MFA (TOTP) and SMS phone verification are deferred for a future milestone.
- Clinical modules, consent capture, and remaining domain endpoints remain for upcoming milestones.
- Permanent automated coverage for HTTP and browser flows remains outstanding.
