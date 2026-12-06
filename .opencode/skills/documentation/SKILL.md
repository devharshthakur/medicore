---
name: documentation
description: Fetch current library documentation through available MCP servers or official documentation indexes. Use for project library work and code-writing tasks.
---

# Documentation

Fetch current documentation before relying on library APIs, configuration, or behavior. Library skills provide implementation guidance; they do not replace fetching documentation. Follow higher-priority source, version, and exception rules.

## Route

1. If a library-specific MCP server is available, use it first, following its instructions.
2. Use Context7 when required by its instructions. Otherwise, use it when the library MCP is unavailable or insufficient. Follow its version, source-code, and feedback rules.
3. If MCP documentation is unavailable or insufficient, read `references/sitemaps.md`. Use the official live `llms.txt` index when available; otherwise use the catalog's repository documentation index. Fetch targeted documentation pages with `webfetch`.
4. If these sources do not answer the question, use official site navigation or search, then web search as needed. Report sources that were unavailable or insufficient.

Prefer current upstream documentation. Follow any higher-priority installed-version requirement; otherwise flag known differences that could affect the project. Cite documentation pages when reporting library behavior. Do not invent URLs or treat index entries as documentation content.
