alter type public.app_role add value if not exists 'registrar';
alter type public.app_role add value if not exists 'department_head';
alter type public.app_role add value if not exists 'dean';

alter table public.user_roles
  add column if not exists scope_faculty_id uuid references public.faculties(id) on delete cascade,
  add column if not exists scope_program_id uuid references public.programs(id) on delete cascade;

create index if not exists user_roles_scope_idx on public.user_roles (user_id, scope_faculty_id, scope_program_id);