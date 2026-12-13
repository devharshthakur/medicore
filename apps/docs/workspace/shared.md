# Shared package: `@medcore/shared`

`apps/shared/` is a private TypeScript workspace package intended for code shared across apps. No app imports it yet, so it currently provides no runtime functionality to the workspace.

The package entry point is `src/index.ts`.

## Commands

Run from the repository root:

| Command                                 | Purpose                |
| --------------------------------------- | ---------------------- |
| `vp run '@medcore/shared#lint'`         | Lint the package       |
| `vp run '@medcore/shared#typecheck'`    | Type-check the package |
| `vp run '@medcore/shared#format:check'` | Check formatting       |

## Package README

The package-level `apps/shared/README.md` is a short entry point for contributors browsing the source tree.
