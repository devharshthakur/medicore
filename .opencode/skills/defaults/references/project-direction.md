# Project direction

These decisions provide context for product and submission work. They do not replace the PRD, grant implementation authority, or resolve conflicts with the PRD.

## Product and submission

- MedCore is an internship project for mentor review. The target is a deployed, multi-tenant SaaS demonstration using entirely invented data, not real patient care.
- The repository is intended to be public under the MIT license. Public source is visible and reusable under that license; it cannot be kept hidden. Confirm ownership and permission to use MIT with the mentor.
- Provide a one-shot Docker setup so the mentor can start the core application and demo data locally without separately installing application dependencies. Identify external services and credentials needed for complete workflows.
- The local setup supplements, not replaces, the required live demo. The intended deployment follows the original brief's named providers: Vercel for the frontend and AWS EC2 for the backend.

## Hospitals and patients

- Treat each hospital branch as a separate hospital tenant. Staff are scoped to one hospital; the Super Admin manages hospitals across the platform. Hospital data must remain isolated.
- Require a patient account before registration. Reception can invite a patient by email, and the patient verifies the account for portal access. The PRD does not explicitly require or describe a record without an account.
- The account-first approach leaves patients without email without a specified registration path. Raise this limitation with the mentor; do not silently assume an alternative.

## Scope and priorities

- All features listed as in scope in the PRD remain required. No scope reduction has been agreed. If the four-week timeline is insufficient, discuss the timeline rather than silently dropping requirements.
- Build the Auth, Appointments, EMR, and Billing journey end to end first. This is an ordering decision, not permission to omit other required modules, roles, security controls, tests, or deliverables.
- Self-hosting as a product offering is a future possibility, not a substitute for the SaaS submission. The Docker reviewer setup does not establish a supported self-hosted product.
- Keep the PRD's explicitly out-of-scope features out of this version unless the user changes direction.

## Open questions

- Does the mentor permit the MIT license and public release under the internship's ownership terms?
- What registration path, if any, is acceptable for patients without email?
- Which required workflows need external services or credentials during local review, and are any local substitutes acceptable to the mentor?
