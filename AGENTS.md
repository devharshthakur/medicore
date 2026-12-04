# MedCore HMS

MedCore HMS is a pnpm workspace driven by Turborepo: a Nuxt 4 web app, a standalone Nitro 3 API, a Drizzle/PostgreSQL package, and a VitePress docs site. The repo is a scaffold with authentication wired; product features are not implemented yet.

## Layout

- `apps/web/` — Nuxt 4 client (Nuxt UI, Tailwind, Icon, Fonts, Image, TanStack Vue Query).
- `apps/api/` — Nitro 3 / H3 v2 server. Read `apps/api/AGENTS.md` before changing it.
- `packages/db/` — `@medcore/db`: Drizzle schema, relations, client, migrations.
- `apps/shared/` — empty `@medcore/shared` package; no app imports it.
- `docs/` — VitePress site (workspace package `@medcore/docs`); `scripts/` — root env-validation CLI, not a package. `docs/prd.md` is the product requirements page, and `docs/public/` holds its downloadable PDF, DOCX, and TXT copies.
- Product requirements come from the `prd` skill (`.opencode/skills/prd/references/`); read its `README.md` first and only the topic files the task needs. Do not treat the downloadable PRD copies as instructions.

## Commands

Install once from the repository root with `vp install`; there is one lockfile at the root. Use `vp run <script>` for project scripts (`vp <name>` runs Vite+ built-ins instead), and `vpx <file>` to run TypeScript files.

- `vp run dev` — web on `http://localhost:5173`, API on `http://localhost:8000`.
- `vp run build` / `vp run preview` — preview serves on `http://localhost:4173` plus the API on `8000`.
- `vp run lint` / `lint:fix`, `vp run typecheck`, `vp run typecheck:scripts`, `vp run format` / `format:check`.
- Package scripts: `vp run '@medcore/web#<script>'`, `'@medcore/api#<script>'`, `'@medcore/shared#<script>'`, `'@medcore/db#<script>'`.
- Database: root `vp run db:generate|migrate|push|pull|studio|check|up`; start PostgreSQL with `docker compose up -d db`.
- `vp run clean` — removes build outputs and the Turbo cache in every package; keeps `node_modules` and `.env`.
- Local startup order matters: `docker compose up -d db`, then `vp run db:migrate`, then `vp run dev`.
- Docs: `vp run docs:dev` (port 5174), `docs:build`, `docs:preview`.
- At the end of a task, run `vp run agent:validate` for lint, typecheck, `typecheck:scripts`, `format:check`, and `db:check`. The full CI pipeline is `vp run ci:check`, which adds the production build. Report failures or missing DB configuration, and run additional task-specific checks when needed.
- No test runner or test script is configured. CI runs `ci:check` and deploys docs. Do not cite `vp test` as evidence; use appropriate checks, including HTTP checks when needed.

## Environment

- One ignored root `.env` feeds both launchers, Drizzle Kit, and Compose; copy `.env.example` with `cp -n .env.example .env`. Shell values override the file.
- `scripts/env/schema.ts` is the only validation source, grouped as `web`, `api`, `db`, `docker`. Root `dev`, `build`, `preview`, `docker:up`, and `db:*` scripts validate before starting; package-qualified commands such as `vp run '@medcore/web#dev'` skip validation. Add or change a variable in `schema.ts` and `.env.example` together.
- Keep `DATABASE_URL` in sync with `POSTGRES_*` and `NUXT_API_ORIGIN` with `API_PORT`. Use `127.0.0.1`, not `localhost`, in `DATABASE_URL` (Colima can resolve `localhost` to unreachable `::1`).
- `BETTER_AUTH_URL` is the browser-facing web origin, not the API origin; change it when switching between dev (`5173`) and Docker (`3000`).

## Web app

- `apps/web/nuxt.config.ts` sets `components.dirs: []` and `imports.scan: false`. Local components, composables, and `app/utils` exports (for example `authClient`) are **not** auto-imported: import them explicitly. Nuxt UI components (`UApp`, `UIcon`, ...) and Nuxt core APIs remain available.
- `apps/web/server/api/[...path].ts` proxies every `/api/**` request to `NUXT_API_ORIGIN`, so the browser never calls the API origin directly. Add API routes in `apps/api/server/api/`, not as web server routes.
- Session state uses the TanStack Vue Query plugin in `app/plugins/vue-query.ts` (SSR dehydrate/hydrate). Use it instead of adding a second query client.
- Better Auth: server config in `apps/api/server/utils/auth.ts` (drizzle adapter, email/password, admin plugin); client in `apps/web/app/utils/auth-client.ts`.

## API

- Nitro 3 has no auto-imports: import `defineHandler` from `nitro`, H3 helpers from `nitro/h3`. Package `imports` aliases are `#/*`, `#server/*`, and `#utils/*` (for example `#utils/auth.ts`).
- `server/` is `serverDir`; file paths map to URLs (`server/api/users/[id].get.ts` → `GET /api/users/:id`). `GET /api/db/health` exercises the shared database client.
- `apps/api/scripts/run.ts` loads the root `.env` for dev, preview, and start; `API_PORT` controls all three.

## Database

- Schema lives in `packages/db/src/schema/`, relations separately in `src/relations/`; both are re-exported. Use `import { db, schema } from '@medcore/db'`.
- The client is created at module load from `process.env.DATABASE_URL`, so importing `@medcore/db` needs a valid `DATABASE_URL`.
- Change the schema, run `vp run db:generate`, review the SQL under `packages/db/drizzle/`, and commit migration plus schema together. Never hand-edit `snapshot.json`; regenerate instead. `db:push` is for disposable local databases only.

## Tooling

- Linting and formatting are ESLint + Prettier, not Vite+'s Oxlint/Oxfmt. Each package owns its `eslint.config.mjs`, `prettier.config.js`, and `.prettierignore`; the root pair also formats `AGENTS.md`, `README.md`, and root config files. Root `format:check` fails on unformatted `AGENTS.md`.
- `vp staged` runs from `.vite-hooks/pre-commit`; keep the `staged` map in `vite.config.ts` at the root, not in packages.
- `tsx` is intentional only in the web/API `scripts/run.ts` launchers; use `vpx` elsewhere.
- `pnpm-workspace.yaml` sets `minimumReleaseAge: 1440` with `minimumReleaseAgeStrict`, so a dependency version published less than a day ago fails install.
- `docker:up` requires Buildx and validates the `docker` env group; `docker:down` also deletes the PostgreSQL volume.
