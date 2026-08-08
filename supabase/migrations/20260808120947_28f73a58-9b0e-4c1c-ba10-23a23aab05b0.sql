-- ENUMS
CREATE TYPE public.support_ticket_status AS ENUM ('open','awaiting_student','answered','resolved','closed');
CREATE TYPE public.support_ticket_category AS ENUM ('technical','academic','financial','other');
CREATE TYPE public.support_ticket_priority AS ENUM ('low','normal','high','urgent');
CREATE TYPE public.print_job_status AS ENUM ('pending','processing','done','failed');

-- SUPPORT TICKETS
CREATE TABLE public.support_tickets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  requester_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  category public.support_ticket_category NOT NULL DEFAULT 'other',
  priority public.support_ticket_priority NOT NULL DEFAULT 'normal',
  subject text NOT NULL,
  status public.support_ticket_status NOT NULL DEFAULT 'open',
  assigned_to uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  idempotency_key text,
  last_activity_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX support_tickets_idem_idx ON public.support_tickets (requester_id, idempotency_key) WHERE idempotency_key IS NOT NULL;
CREATE INDEX support_tickets_requester_idx ON public.support_tickets (requester_id, last_activity_at DESC);
CREATE INDEX support_tickets_status_idx ON public.support_tickets (status, last_activity_at DESC);

GRANT SELECT, INSERT, UPDATE ON public.support_tickets TO authenticated;
GRANT ALL ON public.support_tickets TO service_role;
ALTER TABLE public.support_tickets ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.is_support_agent(_uid uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT private.has_role(_uid,'super_admin')
      OR private.has_role(_uid,'staff')
      OR private.has_role(_uid,'student_affairs');
$$;
REVOKE ALL ON FUNCTION public.is_support_agent(uuid) FROM public;
GRANT EXECUTE ON FUNCTION public.is_support_agent(uuid) TO authenticated, service_role;

CREATE POLICY "tickets_select_own_or_agent" ON public.support_tickets
FOR SELECT TO authenticated
USING (requester_id = auth.uid() OR public.is_support_agent(auth.uid()));

CREATE POLICY "tickets_insert_own" ON public.support_tickets
FOR INSERT TO authenticated
WITH CHECK (requester_id = auth.uid());

CREATE POLICY "tickets_update_agent" ON public.support_tickets
FOR UPDATE TO authenticated
USING (public.is_support_agent(auth.uid()))
WITH CHECK (public.is_support_agent(auth.uid()));

CREATE TRIGGER support_tickets_set_updated_at BEFORE UPDATE ON public.support_tickets
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- TICKET MESSAGES
CREATE TABLE public.support_ticket_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_id uuid NOT NULL REFERENCES public.support_tickets(id) ON DELETE CASCADE,
  author_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  body text NOT NULL,
  internal_note boolean NOT NULL DEFAULT false,
  attachment_path text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX support_ticket_messages_ticket_idx ON public.support_ticket_messages (ticket_id, created_at);

GRANT SELECT, INSERT ON public.support_ticket_messages TO authenticated;
GRANT ALL ON public.support_ticket_messages TO service_role;
ALTER TABLE public.support_ticket_messages ENABLE ROW LEVEL SECURITY;

CREATE POLICY "ticket_messages_select" ON public.support_ticket_messages
FOR SELECT TO authenticated
USING (
  public.is_support_agent(auth.uid())
  OR (
    internal_note = false
    AND EXISTS (SELECT 1 FROM public.support_tickets t WHERE t.id = ticket_id AND t.requester_id = auth.uid())
  )
);

CREATE POLICY "ticket_messages_insert" ON public.support_ticket_messages
FOR INSERT TO authenticated
WITH CHECK (
  author_id = auth.uid()
  AND (
    public.is_support_agent(auth.uid())
    OR (
      internal_note = false
      AND EXISTS (SELECT 1 FROM public.support_tickets t WHERE t.id = ticket_id AND t.requester_id = auth.uid())
    )
  )
);

CREATE OR REPLACE FUNCTION public.touch_support_ticket()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  t public.support_tickets;
BEGIN
  SELECT * INTO t FROM public.support_tickets WHERE id = NEW.ticket_id;
  UPDATE public.support_tickets
     SET last_activity_at = now(),
         status = CASE
           WHEN NEW.internal_note THEN status
           WHEN NEW.author_id = t.requester_id THEN 'open'::public.support_ticket_status
           ELSE 'answered'::public.support_ticket_status
         END
   WHERE id = NEW.ticket_id;

  IF NOT NEW.internal_note AND NEW.author_id <> t.requester_id THEN
    INSERT INTO public.notifications (user_id, source_system, title, message, link)
    VALUES (t.requester_id, 'system', 'Support ticket updated', t.subject, '/support/' || t.id::text);
  END IF;
  RETURN NEW;
END; $$;

CREATE TRIGGER support_ticket_messages_touch AFTER INSERT ON public.support_ticket_messages
FOR EACH ROW EXECUTE FUNCTION public.touch_support_ticket();

-- REQUEST TRANSITION LEDGER
CREATE TABLE public.request_transitions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  request_type public.request_type NOT NULL,
  from_status public.request_status NOT NULL,
  to_status public.request_status NOT NULL,
  allowed_roles text[] NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (request_type, from_status, to_status)
);
GRANT SELECT ON public.request_transitions TO authenticated;
GRANT ALL ON public.request_transitions TO service_role;
ALTER TABLE public.request_transitions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "request_transitions_read" ON public.request_transitions
FOR SELECT TO authenticated USING (true);

INSERT INTO public.request_transitions (request_type, from_status, to_status, allowed_roles)
SELECT t.rt, m.f, m.s, m.roles
FROM (SELECT unnest(enum_range(NULL::public.request_type)) AS rt) t,
     (VALUES
       ('open'::public.request_status,'in_review'::public.request_status, ARRAY['staff','registrar','dean','teacher','student_affairs','super_admin']),
       ('open','rejected', ARRAY['staff','registrar','dean','super_admin']),
       ('open','closed', ARRAY['registrar','super_admin']),
       ('in_review','approved', ARRAY['registrar','dean','teacher','student_affairs','super_admin']),
       ('in_review','rejected', ARRAY['registrar','dean','teacher','student_affairs','super_admin']),
       ('in_review','open', ARRAY['registrar','dean','staff','super_admin']),
       ('approved','closed', ARRAY['registrar','staff','student_affairs','super_admin']),
       ('rejected','closed', ARRAY['registrar','staff','student_affairs','super_admin'])
     ) AS m(f,s,roles);

CREATE OR REPLACE FUNCTION public.assert_request_transition()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.status = OLD.status THEN
    RETURN NEW;
  END IF;
  IF current_setting('role', true) = 'service_role' OR auth.role() = 'service_role' THEN
    RETURN NEW;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.request_transitions
    WHERE request_type = NEW.type AND from_status = OLD.status AND to_status = NEW.status
  ) THEN
    RAISE EXCEPTION 'ILLEGAL_TRANSITION: % -> % for %', OLD.status, NEW.status, NEW.type;
  END IF;
  RETURN NEW;
END; $$;

CREATE TRIGGER requests_assert_transition BEFORE UPDATE ON public.requests
FOR EACH ROW EXECUTE FUNCTION public.assert_request_transition();

-- STUDENT ID CARDS
CREATE TABLE public.student_id_cards (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  card_number text NOT NULL UNIQUE,
  issued_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz,
  revoked_at timestamptz,
  issued_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  photo_path text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX student_id_cards_student_idx ON public.student_id_cards (student_id, issued_at DESC);

GRANT SELECT, INSERT, UPDATE ON public.student_id_cards TO authenticated;
GRANT ALL ON public.student_id_cards TO service_role;
ALTER TABLE public.student_id_cards ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.is_registry_officer(_uid uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT private.has_role(_uid,'super_admin')
      OR private.has_role(_uid,'student_affairs')
      OR private.has_role(_uid,'registrar');
$$;
REVOKE ALL ON FUNCTION public.is_registry_officer(uuid) FROM public;
GRANT EXECUTE ON FUNCTION public.is_registry_officer(uuid) TO authenticated, service_role;

CREATE POLICY "id_cards_select" ON public.student_id_cards
FOR SELECT TO authenticated
USING (
  public.is_registry_officer(auth.uid())
  OR EXISTS (SELECT 1 FROM public.students s WHERE s.id = student_id AND s.user_id = auth.uid())
);
CREATE POLICY "id_cards_insert_officer" ON public.student_id_cards
FOR INSERT TO authenticated WITH CHECK (public.is_registry_officer(auth.uid()));
CREATE POLICY "id_cards_update_officer" ON public.student_id_cards
FOR UPDATE TO authenticated
USING (public.is_registry_officer(auth.uid()))
WITH CHECK (public.is_registry_officer(auth.uid()));

CREATE TRIGGER student_id_cards_set_updated_at BEFORE UPDATE ON public.student_id_cards
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- PRINT JOBS
CREATE TABLE public.print_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind text NOT NULL DEFAULT 'id_card',
  status public.print_job_status NOT NULL DEFAULT 'pending',
  params jsonb NOT NULL DEFAULT '{}'::jsonb,
  total_items integer NOT NULL DEFAULT 0,
  processed_items integer NOT NULL DEFAULT 0,
  output_path text,
  error_message text,
  idempotency_key text,
  requested_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX print_jobs_idem_idx ON public.print_jobs (requested_by, idempotency_key) WHERE idempotency_key IS NOT NULL;
CREATE INDEX print_jobs_status_idx ON public.print_jobs (status, created_at);

GRANT SELECT, INSERT ON public.print_jobs TO authenticated;
GRANT ALL ON public.print_jobs TO service_role;
ALTER TABLE public.print_jobs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "print_jobs_select_officer" ON public.print_jobs
FOR SELECT TO authenticated
USING (public.is_registry_officer(auth.uid()) OR requested_by = auth.uid());
CREATE POLICY "print_jobs_insert_officer" ON public.print_jobs
FOR INSERT TO authenticated
WITH CHECK (public.is_registry_officer(auth.uid()) AND requested_by = auth.uid());

CREATE TRIGGER print_jobs_set_updated_at BEFORE UPDATE ON public.print_jobs
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE FUNCTION public.claim_print_job()
RETURNS public.print_jobs LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  job public.print_jobs;
BEGIN
  SELECT * INTO job FROM public.print_jobs
   WHERE status = 'pending'
     AND pg_try_advisory_xact_lock(hashtext(id::text))
   ORDER BY created_at
   FOR UPDATE SKIP LOCKED
   LIMIT 1;

  IF job.id IS NULL THEN
    RETURN NULL;
  END IF;

  UPDATE public.print_jobs SET status = 'processing', updated_at = now()
   WHERE id = job.id RETURNING * INTO job;
  RETURN job;
END; $$;
REVOKE ALL ON FUNCTION public.claim_print_job() FROM public;
GRANT EXECUTE ON FUNCTION public.claim_print_job() TO service_role;