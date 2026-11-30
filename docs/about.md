---
title: About
---

# About MedCore HMS

I'm building MedCore HMS as an internship project to explore software for hospital operations. The long-term goal is to support day-to-day work, from appointments to billing, across multiple hospitals while keeping each hospital's data separate.

## Current status

MedCore HMS is still a scaffold. The project can run locally, but its hospital workflows have not been implemented. It is not ready for real patient care. Use invented data only.

## Project structure

The repository is organized as a workspace:

```text
medicore/
├── apps/
│   ├── api/       # API server
│   ├── shared/    # Shared code
│   └── web/       # Web app
├── docs/          # Project documentation
├── packages/
│   └── db/        # Database schema and migrations
└── scripts/       # Environment validation
```
