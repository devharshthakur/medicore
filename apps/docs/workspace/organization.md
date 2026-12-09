# Organization package: `@medcore/organization`

`packages/organization/` owns the custom Better Auth plugin and shared hospital and invitation workflows. It depends on `@medcore/db` and Better Auth, but never imports `@medcore/auth`.

## Ownership

- The Better Auth plugin validates hospital scope during sign-up and blocks direct role or hospital-scope updates. `@medcore/auth` registers the plugin and retains user, session, and authentication audit hooks.
- Shared services own verified-hospital listing, hospital creation and verification, invitation creation and acceptance, token hashing, expiry, role policy, and database transactions.
- Nitro routes remain HTTP adapters. They own body validation, trusted-origin checks, access-token authentication, tenant scope checks, response mapping, and request audit metadata.
- Mail delivery, password hashing, and verification OTP dispatch enter the services as injected capabilities.

The package does not change database schema or the tenant model.

## Commands

Run from the repository root:

| Command                                      | Purpose                |
| -------------------------------------------- | ---------------------- |
| `vp run '@medcore/organization#lint'`        | Lint the package       |
| `vp run '@medcore/organization#typecheck'`   | Type-check the package |
| `vp run '@medcore/organization#format:check'` | Check formatting       |

See [authentication and onboarding](../reference/auth-onboarding.md) for API behavior and invitation rules.
