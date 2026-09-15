# PIU mobile — documentation set

Rewritten 2026-09-14. Everything in this folder was verified against the running
code and the live database on that date. The previous files (`00-handoff.md`,
`01-…` … `06-…`) and the `capacitor/` folder were deleted because they described
endpoints, screens and a wrapper setup that no longer matched the system.

| File | What it is for |
| --- | --- |
| [`01-backend-integration.md`](01-backend-integration.md) | Sign-in, tokens, response envelope, errors, what the app may and may not do |
| [`02-api-reference.md`](02-api-reference.md) | Every `/api/mobile/v1/*` endpoint, verbatim from the route files |
| [`03-course-materials.md`](03-course-materials.md) | Listing and downloading course material — read this before building the course screen |
| [`04-design-reference.md`](04-design-reference.md) | Colours, type, spacing, screen inventory, Arabic-first rules |
| [`05-packaging.md`](05-packaging.md) | Shipping the student surface as an installable app |
| [`06-capacitor-implementation.md`](06-capacitor-implementation.md) | Step-by-step Capacitor build: prerequisites, native projects, plugins, signing, deep links |
| [`07-team-onboarding-and-release-checklist.md`](07-team-onboarding-and-release-checklist.md) | Reading order, what the team must request from us, definition of done, pre-release checklist |
| `assets/` | Logo, icons and photography the app may reuse |

Base URLs (immutable, safe to hard-code):

- production `https://www.piu-syr.education`
- preview `https://project--52f418b1-6eab-4300-af2f-22e87812493a-dev.lovable.app`

Two hard rules for anyone working from these documents:

1. The mobile API is a thin facade over the same server modules the web portal
   uses. Never re-implement a rule in the app — if a rule is missing, add it to
   the server module.
2. No secret key ever ships inside the app. Only the public API key and the
   signed-in student's own token.
