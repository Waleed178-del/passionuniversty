create or replace function private.redact_audit_metadata(_value jsonb)
returns jsonb
language plpgsql
immutable
set search_path = ''
as $$
declare
  _key text;
  _out jsonb;
  _item jsonb;
  _arr jsonb;
begin
  if _value is null then
    return null;
  end if;

  case jsonb_typeof(_value)
    when 'object' then
      _out := '{}'::jsonb;
      for _key in select k from jsonb_object_keys(_value) as k loop
        if lower(regexp_replace(_key, '[^a-zA-Z0-9_]', '', 'g')) ~ '(national_?id|nationalid|password|token|authorization|api_?key|secret|otp|card_number)$' then
          _out := _out || jsonb_build_object(_key, to_jsonb('[redacted]'::text));
        else
          _out := _out || jsonb_build_object(_key, private.redact_audit_metadata(_value -> _key));
        end if;
      end loop;
      return _out;
    when 'array' then
      _arr := '[]'::jsonb;
      for _item in select value from jsonb_array_elements(_value) loop
        _arr := _arr || jsonb_build_array(private.redact_audit_metadata(_item));
      end loop;
      return _arr;
    when 'string' then
      return to_jsonb(regexp_replace(_value #>> '{}', '\d{9,20}', '[redacted]', 'g'));
    else
      return _value;
  end case;
end;
$$;

revoke all on function private.redact_audit_metadata(jsonb) from public, anon, authenticated;
grant execute on function private.redact_audit_metadata(jsonb) to service_role;

create or replace function public.audit_log_redact_metadata()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.metadata := private.redact_audit_metadata(new.metadata);
  return new;
end;
$$;

revoke all on function public.audit_log_redact_metadata() from public, anon, authenticated;

drop trigger if exists audit_log_redact_metadata_trg on public.audit_log;
create trigger audit_log_redact_metadata_trg
  before insert or update of metadata on public.audit_log
  for each row execute function public.audit_log_redact_metadata();

-- Scrub any historical rows that carry identifier-shaped payloads.
update public.audit_log
   set metadata = private.redact_audit_metadata(metadata)
 where metadata is not null
   and (metadata::text ~* 'national_?id' or metadata::text ~ '\d{9,20}');