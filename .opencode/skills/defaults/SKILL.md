---
name: Project Defaults
description: Apply MedCore project decisions for documentation, product requirements, Vue, Nuxt, and UI work.
---

# Project defaults

Apply these defaults to MedCore work unless an explicit user request, safety rule, permission rule, or approval gate requires otherwise. They do not grant permission for edits, installs, delegation, or other operations.

## Documentation

Before code-writing tasks, using or adding a third-party library, or relying on library APIs, configuration, or behavior, fetch current documentation. Do not rely on memory or unreviewed snippets. Flag known differences from installed versions.

Follow `documentation` for the authoritative route: library documentation MCPs first, official indexes second, Context7 third, and site navigation or web search last. This overrides global Context7-first guidance. Load `documentation` when permitted; otherwise read `.opencode/skills/documentation/SKILL.md` and its relevant references. Library skills provide implementation guidance; load the skills required below in addition to fetching documentation.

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
