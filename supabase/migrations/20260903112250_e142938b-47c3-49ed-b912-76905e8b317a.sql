create table if not exists public.job_leases (
  job_name text primary key,
  locked_at timestamptz not null default now(),
  expires_at timestamptz not null,
  correlation_id text
);

grant all on public.job_leases to service_role;
alter table public.job_leases enable row level security;
-- No policies on purpose: this table is service-role only.

revoke all on public.job_leases from anon, authenticated;

create or replace function public.ops_claim_job_lease(_job text, _ttl_seconds integer, _correlation_id text default null)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  _claimed boolean := false;
begin
  insert into public.job_leases as l (job_name, locked_at, expires_at, correlation_id)
  values (_job, now(), now() + make_interval(secs => _ttl_seconds), _correlation_id)
  on conflict (job_name) do update
    set locked_at = now(),
        expires_at = now() + make_interval(secs => _ttl_seconds),
        correlation_id = _correlation_id
    where l.expires_at < now()
  returning true into _claimed;

  return coalesce(_claimed, false);
end;
$$;

create or replace function public.ops_release_job_lease(_job text)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.job_leases set expires_at = now() - interval '1 second' where job_name = _job;
$$;

create or replace function public.ops_prune_table(_table text, _column text, _cutoff timestamptz, _limit integer)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  _removed integer := 0;
begin
  if _table not in (
    'app_events', 'app_metric_increments', 'app_metrics', 'job_runs',
    'rate_limit_events', 'session_fingerprints', 'payment_webhook_events',
    'national_id_access_log'
  ) then
    raise exception 'ops_prune_table: table % is not prunable', _table;
  end if;

  if _column not in ('created_at', 'started_at', 'minute', 'occurred_at') then
    raise exception 'ops_prune_table: column % is not allowed', _column;
  end if;

  execute format(
    'delete from public.%I where ctid in (select ctid from public.%I where %I < $1 order by %I limit $2)',
    _table, _table, _column, _column
  ) using _cutoff, greatest(_limit, 1);

  get diagnostics _removed = row_count;
  return _removed;
end;
$$;

revoke all on function public.ops_claim_job_lease(text, integer, text) from public, anon, authenticated;
revoke all on function public.ops_release_job_lease(text) from public, anon, authenticated;
revoke all on function public.ops_prune_table(text, text, timestamptz, integer) from public, anon, authenticated;

grant execute on function public.ops_claim_job_lease(text, integer, text) to service_role;
grant execute on function public.ops_release_job_lease(text) to service_role;
grant execute on function public.ops_prune_table(text, text, timestamptz, integer) to service_role;