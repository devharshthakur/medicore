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
| `GET /api/auth/me` | Valid access token. Returns id, name, email, role, hospital, verification state. |
| `GET /api/hospitals` | Public. Verified hospital IDs and names only. |
| `POST /api/hospitals` | Super Admin, email verified. Creates an organization and a pending hospital. |
| `POST /api/hospitals/:id/verify` | Super Admin, email verified. Sets `verifiedAt`. |
| `POST /api/invitations` | Super Admin (Hospital Admin), Hospital Admin (staff), Receptionist (patient), email verified and tenant scoped. |
| `POST /api/invitations/accept` | Public, with a valid single-use invitation token. |

The public hospital picker is an explicit PRD exception for patient sign-up and still needs mentor review. Patients without email have no registration path yet.

## Invitation rules

- Invitations expire after 24 hours and are single use.
- An invitation is bound to its email, hospital, and role. Acceptance ignores caller-supplied role or hospital values.
- Existing accounts are rejected, including accounts in the same hospital.
- The hospital must be verified when the invitation is created and when it is accepted.
- Acceptance locks the invitation row, creates the user and credential account in one transaction, and marks the invitation accepted. Concurrent accepts cannot both succeed.
- The invited account still verifies its email with the existing 6-digit OTP before sign-in.
- The invitation link is `/auth/accept-invitation?token=...`. The screen belongs to the client onboarding issue; this API contract is stable for it.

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

- Issue #18 owns the application-wide permission matrix and tenant isolation for the remaining endpoints.
- Issue #19 owns invitation, consent, and onboarding screens.
- MFA and phone verification are out of scope here.
- Permanent automated coverage for these HTTP scenarios remains outstanding.
