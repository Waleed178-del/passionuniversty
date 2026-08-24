create table public.contact_messages (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 120),
  email text not null check (char_length(email) between 3 and 320),
  subject text not null check (char_length(subject) between 3 and 200),
  message text not null check (char_length(message) between 10 and 5000),
  locale text not null default 'ar',
  created_at timestamptz not null default now()
);

GRANT INSERT ON public.contact_messages TO anon, authenticated;
GRANT SELECT ON public.contact_messages TO authenticated;
GRANT ALL ON public.contact_messages TO service_role;

ALTER TABLE public.contact_messages ENABLE ROW LEVEL SECURITY;

create policy "Anyone can submit a contact message"
on public.contact_messages
for insert
to anon, authenticated
with check (true);

create policy "Staff can read contact messages"
on public.contact_messages
for select
to authenticated
using (
  private.has_role(auth.uid(), 'staff')
  or private.has_role(auth.uid(), 'super_admin')
  or private.has_role(auth.uid(), 'student_affairs')
);