<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

- CMS-managed public imagery references `media_assets.id`; public components resolve signed URLs at render time so expiring URLs are never stored.
- Homepage hero slides and study-track presentation live in versioned `cms_pages.blocks`; programme catalogue truth remains in `programs` and `faculties`.
- Online payment providers implement `PaymentGateway` (src/lib/payment-gateways/) and are registered in `registry.server.ts`; checkout/settlement code stays provider-neutral — so new methods need no changes to settlement, UI or mobile endpoints.
- Online payments are recorded only via `settle_payment_attempt` after the gateway itself confirms the bill; clients and staff can never mark an online attempt paid — prevents forged settlements.
- ShamCash credentials: the app reads `SHAMCASH_*` (live); tests/scripts (VITEST, NODE_ENV=test or SHAMCASH_MODE=test) read `SHAMCASH_TEST_*` (staging) — so automated checks never create real bills.

- Staff change a student's password only through `resetStudentPasswordFn` (`src/lib/student-password.*`): server-side role/target/freshness/rate checks and an audit row for every attempt — so no unaudited or privilege-escalating password path exists.
- Component marks are stored separately from legacy grades; result readers use enrollmentResult and database credit/prerequisite checks use enrollment_passed so new outcomes do not reinterpret historical records.
- Learning scopes are enforced on lesson, assignment, submission and storage reads; shared legacy content remains unscoped so historical access is preserved.
- Admin accounts are created only through `createAdminAccountFn` (`src/lib/admin-accounts.*`): founder-only, fresh sign-in, rate-limited, audited without the password — so no unaudited privileged-account path exists.
