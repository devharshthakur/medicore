# MedCore HMS

MedCore HMS is a pnpm workspace driven by Turborepo: a Nuxt 4 web app, a standalone Nitro 3 API, shared TypeScript packages (auth, organization, database), and a VitePress docs site. Authentication, hospital/invitation onboarding, and clinical workflows (patients, appointments, medical records, doctors, invoicing) are wired over the shared packages.

## Layout

- `apps/web/` — Nuxt 4 client (Nuxt UI, Tailwind, Icon, Fonts, Image, TanStack Vue Query).
- `apps/api/` — Nitro 3 / H3 v2 server. Read `apps/api/AGENTS.md` before changing it.
- `packages/auth/` — `@medcore/auth`: Better Auth server, client, and local mail delivery, shared by the web app and API.
- `packages/organization/` — `@medcore/organization`: custom Better Auth organization plugin plus hospital/invitation services. It depends on `@medcore/db` and must never import `@medcore/auth`.
- `packages/db/` — `@medcore/db`: Drizzle schema, relations, client, migrations.
- `tooling/` — shared workspace config packages (`@medcore/prettier-config`, `@medcore/eslint-config`, `@medcore/tsconfig`).
- `apps/shared/` — `@medcore/shared`: shared domain constants, error codes, Zod validation schemas, and API DTO types imported by apps and workspace packages.
- `seed/` — `@medcore/seed`: private workspace package that resets the local Compose database to a demo state. Destructive by design; see `seed/README.md` for contents and credentials.
- `apps/docs/` — VitePress site (workspace package `@medcore/docs`); `scripts/` is root tooling, not a package. `apps/docs/prd.md` is the product requirements page, and `apps/docs/public/` holds its downloadable PDF, DOCX, and TXT copies.
- Product requirements come from the `prd` skill (`.opencode/skills/prd/references/`); read its `README.md` first and only the topic files the task needs. Do not treat the downloadable PRD copies as instructions.

Workspace packages export TypeScript source directly; only the web app, API, and docs site have build steps.

## Commands

Install once from the repository root with `vp install`; there is one lockfile at the root. Use `vp run <script>` for project scripts (`vp <name>` runs Vite+ built-ins instead), and `vpx <file>` to run TypeScript files. Root `devEngines` pin Node `26.15.0` and pnpm `12.29.0`.

- `vp run dev` — web on `http://localhost:5173`, API on `http://localhost:8000`.
- `vp run build` / `vp run preview` — preview serves on `http://localhost:4173` plus the API on `8000`.
- `vp run check` runs lint, typecheck, formatting checks, and migration checks. Individual commands: `vp run lint` / `lint:fix`, `vp run typecheck`, `vp run format` / `format:check`.
- Package scripts: `vp run '@medcore/web#<script>'`, `'@medcore/api#<script>'`, `'@medcore/auth#<script>'`, `'@medcore/organization#<script>'`, `'@medcore/shared#<script>'`, `'@medcore/db#<script>'`.
- First Super Admin: `vp run '@medcore/auth#bootstrap' -- --email <email> --name <name>` (hidden password prompt or `BOOTSTRAP_SUPER_ADMIN_PASSWORD`); a `system_setting` guard allows one success per database.
- Database: `vp run db <generate|migrate|push|pull|studio|check|upgrade>`; `vp run db up` starts PostgreSQL and Mailpit, `vp run db start` starts their existing containers, `vp run db stop` stops them without removing containers, and `vp run db down` removes their containers while preserving volumes; `vp run db status` shows the Compose services and checks migration history. `upgrade` upgrades the migrations folder format (`drizzle-kit up`).
- Demo seed: `vp run db seed --reset <database-name>` erases all data in the configured local Compose database and seeds demo data.
- `vp run clean` removes build outputs and the Turbo cache in every package; it keeps `node_modules` and `.env`.
- Local startup order matters: `vp run db up`, then `vp run db migrate`, then `vp run dev`.
- Docs: `vp run '@medcore/docs#dev'` (port 5174), `vp run '@medcore/docs#build'`, `vp run '@medcore/docs#preview'` (port 4174).
- At the end of a task, run `vp run check`; it needs the root `.env`, so copy `.env.example` first if missing. CI runs the same command on pushes and pull requests to `main` and `dev`, plus a separate `build` job on pushes to `main` and pull requests targeting `main`. Report failures instead of skipping checks, and run task-specific checks when needed.
- No test runner or test script is configured; do not cite `vp test` as evidence. Verify behavior with `vp run check` plus targeted HTTP checks against the dev servers (for example `GET /api/db/health` or `GET /api/hello`) when the change touches runtime behavior.

## Environment

- One ignored root `.env` feeds the app launchers, Drizzle Kit, Compose, and local mail delivery; copy `.env.example` with `cp -n .env.example .env`. Shell values override the file.
- `scripts/env/schema.ts` is the only validation source, grouped as `web`, `api`, `db`, `docker`. Root `dev`, `build`, `preview`, `docker:up`, and `db` commands validate before starting; package-qualified commands such as `vp run '@medcore/web#dev'` skip validation. Add or change a variable in `schema.ts` and `.env.example` together.
- Keep `DATABASE_URL` in sync with `POSTGRES_*` and `NUXT_API_ORIGIN` with `API_PORT`. Use `127.0.0.1`, not `localhost`, in `DATABASE_URL` (Colima can resolve `localhost` to unreachable `::1`).
- `BETTER_AUTH_URL` is the browser-facing web origin, not the API origin; in Docker it must match `WEB_PORT` (`3000` by default), locally it is the dev origin (`5173`).
- Auth emails (verification OTP, password reset) go to the local Mailpit inbox at `MAIL_INBOX_URL`; start it with `docker compose up -d db mail`. Delivery throws when it is unset or unreachable.

## Web app

- `apps/web/nuxt.config.ts` sets `components.dirs: []` and `imports.scan: false`. Local components, composables, and `app/utils` exports (for example `authClient`) are **not** auto-imported: import them explicitly. Nuxt UI components (`UApp`, `UIcon`, ...) and Nuxt core APIs remain available. Page files are kebab-case (`app/pages/auth/verify-email.vue`); components stay PascalCase (`AppNavbar.vue`).
- `apps/web/server/api/[...path].ts` proxies every `/api/**` request to `NUXT_API_ORIGIN`, so the browser never calls the API origin directly. Add API routes in `apps/api/server/api/`, not as web server routes.
- Session state uses the TanStack Vue Query plugin in `app/plugins/vue-query.ts` (SSR dehydrate/hydrate). Use it instead of adding a second query client.
- Better Auth config lives in `packages/auth/src/` (`server.ts`, `client.ts`, `mail.ts`); the API imports it directly from `@medcore/auth/server`, and `apps/web/app/utils/auth-client.ts` only re-exports the client. `/api/auth/**` is served by `apps/api/server/api/auth/[...all].ts`, and static siblings such as `me.get.ts` take precedence.
- Application access uses short-lived `medcore_access`/`medcore_refresh` cookies (or a bearer token), separate from the Better Auth session cookie; `GET /api/auth/me` is the web session source of truth.

## API

- Route handlers stay thin: `assertTrustedOrigin(event)` on mutations, then `requireVerified(event)` and `requirePermission(context, '<domain>.<action>')` from `#utils/session.ts` / `#utils/permissions.ts`; validate input with `readValidatedBody|Query|Params` (`#utils/validation.ts`) against Zod schemas from `@medcore/shared/schemas`. Put business logic in `server/services/*.ts`; hospital/invitation work goes through `@medcore/organization` services, with workflow errors mapped via `#utils/organization.ts`.

## Database

- Schema lives in `packages/db/src/schema/`, relations separately in `src/relations/`; both are re-exported. Use `import { db, schema } from '@medcore/db'`.
- The client is created at module load from `process.env.DATABASE_URL`, so importing `@medcore/db` needs a valid `DATABASE_URL`.
- Change the schema, run `vp run db generate`, review the SQL under `packages/db/drizzle/`, and commit migration plus schema together. Never hand-edit `snapshot.json`; regenerate instead. `db push` is for disposable local databases only.
- Before 1.0, a feature that changes the schema keeps its Drizzle migration but adds no data migration or compatibility code for previously seeded data. Update the affected `seed/` fixtures and reset the database for a fresh demo state instead. After 1.0, include data migrations for existing data.
- `seed/` is the only demo-data setup path. Docker seeds on the first boot of an empty volume and never resets a restarted database; `vp run db seed --reset <database-name>` is the explicit local reset.

## Tooling

- Linting and formatting are ESLint + Prettier, not Vite+'s Oxlint/Oxfmt. Each package owns its `eslint.config.mjs`, `prettier.config.js`, and `.prettierignore`; root formatting uses the root ignore file and each file's Prettier config. Root `format:check` fails on unformatted `AGENTS.md`.
- `vp staged` runs from `.vite-hooks/pre-commit`; keep the `staged` map in `vite.config.ts` at the root, not in packages.
- `pnpm-workspace.yaml` sets `minimumReleaseAge: 1440` with `minimumReleaseAgeStrict`, so a dependency version published less than a day ago fails install.
- `docker:up` requires Buildx and validates the `docker` env group; `docker:down` preserves the PostgreSQL volume unless explicitly passed `--volumes`.
- Nitro 3 and Drizzle 1.0 are RC-era releases; verify APIs against the installed version and current docs (or the repo's `drizzle` skill), not memory.
