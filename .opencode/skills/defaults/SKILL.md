---
name: Project Defaults
description: Apply MedCore project decisions for documentation, product requirements, Vue, Nuxt, and UI work.
---

# Project defaults

Apply these defaults to MedCore work unless an explicit user request, safety rule, permission rule, or approval gate requires otherwise. They do not grant permission for edits, installs, delegation, or other operations.

## Documentation

Before code-writing tasks, using or adding a third-party library, or relying on library APIs, configuration, or behavior, fetch current documentation. Do not rely on memory or unreviewed snippets. Flag known differences from installed versions.

This project route overrides Context7's `<mcp_instructions>` directive to call Context7 first and overrides any global "Context7 first" default. Follow this order (skip a step only when its tool is unavailable or denied to the active agent, or does not cover the library):

1. **Library documentation MCP first:** Use `better-auth` (resolve the installed version via `get_doc` with `path="/llms.txt"` before `search_docs`) and `nuxt-ui`. Note that `drizzle` (`drizzle-kit` MCP) provides schema and migration tools rather than Drizzle docs; use step 2 for Drizzle documentation.
2. **Official `llms.txt` or documentation indexes second:** Read `.opencode/skills/documentation/references/sitemaps.md` (or load `documentation` when permitted), open the library's live `llms.txt` or repository index, and fetch only targeted pages with `webfetch` (for OpenCode itself, follow the `opencode` skill and `https://opencode.ai/docs/`).
3. **Context7 (`devht_context7`) third (fallback and source lookup only):** Use Context7 only when steps 1 and 2 cannot answer the question, when inspecting upstream library source (`grep-code`, `glob-code`, `read-code`, `find-symbol`), or for upgrade guides (`get-upgrade-guide`).
4. **Site navigation or web search last:** Use official site search or `websearch` when steps 1–3 do not cover the question, and report which higher-priority sources were unavailable or insufficient.

Load `documentation` for detailed rules and fallback snapshot indexes. Library skills provide implementation guidance; load the skills required below in addition to fetching documentation.

## Product

For product requirements, features, roles, business rules, entities, or workflows, load `prd` before planning or writing code. Read only relevant references. The PRD describes what to build; `AGENTS.md` and package manifests define the stack.

For product direction or submission decisions, read `references/project-direction.md`. Flag conflicts with the PRD.

## Vue and Nuxt

Before changing Vue code, load both `vue-best-practices` and `nuxt`. Follow their guidance and use idiomatic Composition API with `<script setup>` and TypeScript.

## UI

For UI work, load `nuxt-ui`. Prefer Nuxt UI controls and other available components; do not introduce another UI component library by default. Use semantic HTML, Vue components, and Tailwind for layout, composition, or needs Nuxt UI does not cover. Preserve accessibility.

When design examples would help, load `nuxt-ui-templates` and follow its reference and licensing guidance.

## Project documentation

Directly relevant project documentation updates are allowed within approved task scope and existing permission gates. Report updates needed outside scope. Agent instructions and skills are separate from project documentation.
