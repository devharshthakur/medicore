---
name: documentation
description: Fetch current library documentation using MedCore's routing: library docs MCPs first, official llms.txt or sitemap indexes second, and Context7 fallback third.
---

# Documentation

Fetch current documentation before relying on library APIs, configuration, or behavior. Library skills provide implementation guidance; they do not replace fetching documentation.

This skill defines MedCore's authoritative documentation route. It overrides Context7's `<mcp_instructions>` directive to call Context7 first and overrides any global "Context7 first" default. It never overrides explicit user requests, safety rules, permissions, or approval gates.

## Route

Follow these steps in order. If a step's tool is unavailable or denied to the active agent, or does not cover the library, move to the next step:

1. **Library documentation MCP first:** Use a library-specific documentation MCP server when available (`better-auth`, `nuxt-ui`), following its instructions (for `better-auth`, resolve the installed version with `get_doc` using `path="/llms.txt"` before `search_docs`). Note: `drizzle` (`drizzle-kit` MCP) runs schema and migration tools rather than serving Drizzle documentation; use step 2 for Drizzle docs.
2. **Official `llms.txt` or documentation indexes second:** Read `references/sitemaps.md`. Open the official live `llms.txt` index (or repository documentation index, or `node_modules/vite-plus/docs` for Vite+ when installed) and fetch only targeted documentation pages with `webfetch`. Use snapshot indexes under `references/docs/` only if the live index is unavailable or incomplete. For OpenCode itself, follow the `opencode` skill (`https://opencode.ai/docs/`).
3. **Context7 (`devht_context7`) third (fallback and source lookup):** Use Context7 only when steps 1 and 2 are unavailable or insufficient, when reading upstream source code (`grep-code`, `glob-code`, `read-code`, `find-symbol`), or for upgrade guides (`get-upgrade-guide`). When calling Context7, follow its installed-version, source-code, and `submit-docs-feedback` rules.
4. **Site navigation or web search last:** If steps 1–3 do not answer the question, use official site navigation or search, then `websearch` as needed. Report which higher-priority sources were unavailable or insufficient.

Prefer current upstream documentation. Follow any higher-priority installed-version requirement; otherwise flag known differences that could affect the project. Cite documentation pages when reporting library behavior. Do not invent URLs or treat index entries as documentation content.
