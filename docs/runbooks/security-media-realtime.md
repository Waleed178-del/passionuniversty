# Runbook — investigating `security.media.denied` and `security.realtime.*`

Audience: on-call engineer or platform admin. Time to triage: ~10 minutes.

## 1. What these events are

Denied permission checks are recorded by `src/lib/security-events.server.ts` into
`public.audit_log`. They are **denials**, not errors: the guard did its job. The
signal you are looking for is *volume, repetition and identity*, not a single row.

| Action | Meaning | Written from |
| --- | --- | --- |
| `security.media.denied` | An upload / read / edit / delete of a `media` bucket object failed the folder-and-ownership rules | `src/lib/media-access-guards.ts`, reported via `src/lib/storage.ts` |
| `security.realtime.subscription_denied` | A channel asked for a table outside the allowlist, a non-public schema, or broadcast / presence / private mode | `src/lib/realtime-guards.ts` via `useRealtimeRefresh` |
| `security.realtime.payload_dropped` | A change row arrived that the viewer is not authorized to read, so it was dropped before render | `isPayloadAuthorized` / `partitionAuthorizedPayloads` |
| `security.alert.threshold_exceeded` | A bucket crossed its configured threshold inside the window | `SecurityAlertTracker` |

The metadata column carries `reason`, plus `operation`/`bucket`/`path` for media
and `table`/`channel` for realtime.

## 2. Start in the UI

Open **Security events** (`/security-audit`, staff and super admin only):

- The stacked chart shows daily media vs realtime vs alert volume for 14 days —
  a step change is the thing to chase; a flat low baseline is normal.
- Click a row in **Top reasons** to filter the table to that reason.
- Filter by user, reason, surface and date range to isolate one actor.

Threshold alerts also arrive as in-app notifications for every `super_admin`.

## 3. Queries

Volume by action and reason over the last day:

```sql
select action, metadata->>'reason' as reason, count(*)
from public.audit_log
where action like 'security.%' and created_at > now() - interval '1 day'
group by 1, 2
order by 3 desc;
```

Who is generating them:

```sql
select actor_id, action, metadata->>'reason' as reason, count(*), max(created_at)
from public.audit_log
where action like 'security.%' and created_at > now() - interval '1 day'
group by 1, 2, 3
order by 4 desc
limit 20;
```

Media denials with the exact object path (spot a wrong folder prefix instantly):

```sql
select created_at, actor_id, metadata->>'operation' as op, metadata->>'path' as path,
       metadata->>'reason' as reason
from public.audit_log
where action = 'security.media.denied'
order by created_at desc
limit 50;
```

Realtime denials by table and channel:

```sql
select metadata->>'table' as tbl, metadata->>'channel' as channel,
       metadata->>'reason' as reason, count(*)
from public.audit_log
where action like 'security.realtime.%' and created_at > now() - interval '1 day'
group by 1, 2, 3
order by 4 desc;
```

Alert history (has this fired before?):

```sql
select created_at, metadata
from public.audit_log
where action = 'security.alert.threshold_exceeded'
order by created_at desc
limit 20;
```

## 4. Common root causes

### `security.media.denied`

| Reason | Usual cause | Fix |
| --- | --- | --- |
| `invalid_path` | Upload code omitted the required `cms/` or `course/<course_id>/` prefix | Fix the caller's path construction; the bucket policy is correct |
| `role_required` | A student or teacher tried to write into `cms/` | Expected — only escalate on volume from one actor |
| `not_course_instructor` | Teacher is not in `course_instructors` for that course id, or the course id in the path is wrong | Verify the assignment row; do **not** widen the policy |
| `not_owner` | Edit or delete of an object uploaded by someone else | Expected; staff should use the CMS media library instead |
| `not_enrolled` | Student read of a course asset they are not enrolled in | Check the enrollment; often a stale link in old content |

One user, one reason, a handful of hits → almost always a client bug or a stale
link. One user, many reasons, many paths → probe attempt; check
`session_fingerprints` for that user and consider suspending the account.

### `security.realtime.subscription_denied`

- `table_not_allowed` — a new feature subscribed to a table missing from
  `REALTIME_TABLES` in `src/lib/realtime-guards.ts`. Legitimate features get the
  table added **after** confirming its RLS policies are user-scoped.
- `schema_not_allowed` — code passed `schema: 'auth'`/`storage`; always a bug.
- `broadcast_not_allowed` / `presence_not_allowed` / `private_channel_not_allowed`
  — someone built a chat/presence feature bypassing `CHANNEL_CONFIG`. Client
  payloads are not RLS-checked, so route the feature through a table instead.

### `security.realtime.payload_dropped`

- Small, steady trickle: normal races — access revoked (removed from a
  conversation, unenrolled) while a channel was still open.
- Sudden spike on one table: an RLS policy on that table has been widened and is
  now publishing rows the viewer should not see. Verify the policy first; the
  client-side drop is the last line of defence, not the control.
- Spike from one user across tables: a tampered client. Correlate `actor_id` with
  media denials.

## 5. Tuning the alert thresholds

Thresholds live in `src/lib/security-alerts.ts` and are overridable per
environment (no redeploy of logic needed):

| Variable | Default |
| --- | --- |
| `SECURITY_ALERT_MEDIA_THRESHOLD` | 10 |
| `SECURITY_ALERT_REALTIME_SUB_THRESHOLD` | 5 |
| `SECURITY_ALERT_REALTIME_PAYLOAD_THRESHOLD` | 20 |
| `SECURITY_ALERT_WINDOW_MINUTES` | 10 |
| `SECURITY_ALERT_COOLDOWN_MINUTES` | 30 |

Counting is per `(kind, reason)` in a sliding window, in-process; the cooldown
stops an ongoing attack from flooding the log. `audit_log` remains the source of
truth — counters reset on deploy.

## 6. Escalate when

- A `payload_dropped` spike coincides with a recent migration → review that
  migration's RLS changes and roll back the policy.
- One actor produces sustained denials across both media and realtime → treat as
  account compromise: revoke sessions, force re-auth, review `audit_log` for that
  actor beyond the `security.%` actions.
- A denial reason appears that is not in the tables above → the guard modules
  changed without this runbook; update both.
