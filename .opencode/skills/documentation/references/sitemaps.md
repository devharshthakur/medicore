# Official documentation indexes

Use this catalog as step 2 of `../SKILL.md` when no library-specific documentation MCP covers the library (or when that library MCP is unavailable, insufficient, or denied to the active agent), before falling back to Context7. Open the live index, select the closest page, and fetch only the pages needed with `webfetch`. Resolve relative URLs against the index URL. Check the page covers the question; an index is not the documentation itself.

| Library | Live `llms.txt` or repository index |
| --- | --- |
| Nuxt | https://nuxt.com/llms.txt |
| Vue | https://vuejs.org/llms.txt |
| Nuxt UI | https://ui.nuxt.com/llms.txt |
| Nitro | https://nitro.build/llms.txt |
| H3 | https://h3.dev/llms.txt |
| Better Auth | https://better-auth.com/llms.txt |
| Drizzle | https://orm.drizzle.team/llms.txt |
| TanStack Query | https://tanstack.com/query/latest/llms.txt |
| Tailwind CSS | [Repository index](docs/tailwindcss.md) |
| Zod | https://zod.dev/llms.txt |
| Vite+ | https://viteplus.dev/llms.txt |
| pnpm | [Repository index](docs/pnpm.md) |
| Turborepo | https://turborepo.dev/llms.txt |
| VitePress | https://vitepress.dev/llms.txt |

`llms.txt` indexes and repository branches can change or differ from installed versions. Follow higher-priority version rules and flag known differences. For Better Auth, follow its MCP server's installed-version instructions. For Vite+, installed docs may be available at `node_modules/vite-plus/docs`.

If a live index is unavailable or incomplete, existing snapshot indexes for [Nitro](docs/nitro.md), [Nuxt](docs/nuxt.md), and [Vite+](docs/viteplus.md) are additional fallbacks. These snapshots can be stale. For other libraries, discover the official docs host and `llms.txt`, then the upstream documentation repository. Do not guess paths. If no suitable index or page is available, proceed to Context7 and web search fallback (steps 3–4) in `../SKILL.md`.

Prefer Markdown or source when offered. Avoid full-document downloads unless broad context is necessary; check for truncation. Cite the actual page used when reporting behavior.
