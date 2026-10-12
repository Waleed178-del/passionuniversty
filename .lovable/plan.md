# Staff-initiated student password reset

## Goal
Authorised staff can set a new password for a student from the student's page. Every change (and every refused attempt) is recorded in the activity log with who changed whose password, when, and why. The student is notified.

## Who may do it
- Allowed: `super_admin`, `admin`, `student_affairs`, `registrar` (the student-affairs desk). Plain `staff` only when their department is `student_affairs`.
- Target must hold the `student` role and must not hold any staff/admin role (so nobody can take over a staff or founder account through this path).
- Nobody can use it on their own account (self-service uses the normal reset flow).
- Founder accounts are never targetable.
- All checks run on the server; the button is hidden in the UI for others only as convenience.

## User flow
```text
Student page -> Profile tab -> "Reset password" card (visible to allowed roles)
  -> dialog: new password + confirm + reason (required) + "generate strong password" option
  -> confirm step: "You are changing the password of <name> (<email>)"
  -> server verifies caller role, target, re-authentication freshness, rate limit
  -> password updated, student's other sessions signed out
  -> audit entry + in-app notification to the student
  -> success screen (shows generated password once, copy button) or clear error
```

## Safeguards
- Password rules: 8-72 chars, letters + digits; reason 5-500 chars.
- Rate limit: 10 resets per staff member per hour, 3 per student per hour.
- Audit action `student.password.reset` with actor, target, reason, timestamp; refused attempts logged as `student.password.reset_denied`. The password itself is never logged or stored.
- Student receives a notification ("Your password was changed by the university administration").

## Testing
- Unit tests for the authorisation function: allowed roles, denied roles (teacher, student, finance, plain staff outside student affairs), self-target, non-student target, staff/founder target, input validation, rate-limit refusal, audit written on success and denial, password never in audit metadata.
- Browser check in the preview: admin resets the test student's password, success shown, audit row visible; then sign in as the student with the new password; a teacher account sees no button and a direct call is refused.

## Technical details
- `src/lib/student-password.schemas.ts` (Zod), `student-password.server.ts` (pure authz + orchestration taking injected clients, unit-testable with `fake-supabase`), `student-password.functions.ts` (`createServerFn` + `requireSupabaseAuth`; loads `supabaseAdmin` inside the handler only after role checks via `context.supabase`; calls `auth.admin.updateUserById` and `auth.admin.signOut` for the target).
- Roles read through `context.supabase` from `user_roles`; founder check via `is_founder` rpc. New `STUDENT_PASSWORD_RESET_ROLES` group in `src/lib/roles.ts`.
- UI: `src/components/admin/StudentPasswordReset.tsx` in the Profile tab of `students.$studentId.tsx`; strings in `en.json`/`ar.json`.
- No schema change needed (uses `audit_log`, `notifications`, `rate_limit_events`).
- AGENTS.md rule: staff password changes only through this audited server function.
