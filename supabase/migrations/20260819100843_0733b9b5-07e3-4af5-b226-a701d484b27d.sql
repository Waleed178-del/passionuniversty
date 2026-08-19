-- ============================================================
-- Part 1: phone joins the locked identity fields
-- ============================================================
ALTER TYPE public.profile_change_field ADD VALUE IF NOT EXISTS 'phone';

CREATE OR REPLACE FUNCTION public.protect_profile_identity_fields()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  privileged boolean;
BEGIN
  IF current_setting('role', true) = 'service_role'
     OR auth.role() = 'service_role'
     OR current_setting('app.profile_change_approved', true) = 'on' THEN
    RETURN NEW;
  END IF;

  privileged :=
    private.has_role(auth.uid(), 'super_admin')
    OR private.has_role(auth.uid(), 'staff')
    OR private.has_role(auth.uid(), 'student_affairs');

  IF NOT privileged THEN
    NEW.full_name_ar := OLD.full_name_ar;
    NEW.full_name_en := OLD.full_name_en;
    NEW.email        := OLD.email;
    NEW.phone        := OLD.phone;
  END IF;

  RETURN NEW;
END;
$function$;

-- ============================================================
-- Part 2: course selection ("Mufadala") rounds
-- ============================================================
CREATE TYPE public.preference_round_status AS ENUM
  ('draft', 'open', 'closed', 'allocated', 'published');

CREATE TYPE public.preference_submission_status AS ENUM
  ('draft', 'submitted', 'validated', 'under_review', 'confirmed', 'rejected');

CREATE TYPE public.preference_item_outcome AS ENUM
  ('pending', 'allocated', 'waitlisted', 'rejected');

CREATE TABLE public.preference_rounds (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  term_id uuid NOT NULL REFERENCES public.academic_terms(id) ON DELETE CASCADE,
  name_ar text NOT NULL,
  name_en text NOT NULL,
  status public.preference_round_status NOT NULL DEFAULT 'draft',
  opens_at timestamptz,
  closes_at timestamptz,
  max_preferences integer NOT NULL DEFAULT 8,
  min_preferences integer NOT NULL DEFAULT 1,
  max_credits integer,
  instructions_ar text,
  instructions_en text,
  allocated_at timestamptz,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT preference_rounds_pref_bounds CHECK (max_preferences BETWEEN 1 AND 30),
  CONSTRAINT preference_rounds_min_bounds CHECK (min_preferences BETWEEN 1 AND max_preferences)
);

CREATE INDEX idx_preference_rounds_term ON public.preference_rounds(term_id, status);

GRANT SELECT ON public.preference_rounds TO authenticated;
GRANT INSERT, UPDATE, DELETE ON public.preference_rounds TO authenticated;
GRANT ALL ON public.preference_rounds TO service_role;
ALTER TABLE public.preference_rounds ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.preference_submissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  round_id uuid NOT NULL REFERENCES public.preference_rounds(id) ON DELETE CASCADE,
  student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  status public.preference_submission_status NOT NULL DEFAULT 'draft',
  submitted_at timestamptz,
  validated_at timestamptz,
  decided_at timestamptz,
  reviewed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  review_note text,
  validation_errors jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (round_id, student_id)
);

CREATE INDEX idx_preference_submissions_round ON public.preference_submissions(round_id, status);
CREATE INDEX idx_preference_submissions_student ON public.preference_submissions(student_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.preference_submissions TO authenticated;
GRANT ALL ON public.preference_submissions TO service_role;
ALTER TABLE public.preference_submissions ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.preference_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  submission_id uuid NOT NULL REFERENCES public.preference_submissions(id) ON DELETE CASCADE,
  offering_id uuid NOT NULL REFERENCES public.course_offerings(id) ON DELETE CASCADE,
  rank integer NOT NULL,
  outcome public.preference_item_outcome NOT NULL DEFAULT 'pending',
  outcome_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT preference_items_rank_positive CHECK (rank >= 1 AND rank <= 30),
  UNIQUE (submission_id, rank),
  UNIQUE (submission_id, offering_id)
);

CREATE INDEX idx_preference_items_submission ON public.preference_items(submission_id, rank);
CREATE INDEX idx_preference_items_offering ON public.preference_items(offering_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.preference_items TO authenticated;
GRANT ALL ON public.preference_items TO service_role;
ALTER TABLE public.preference_items ENABLE ROW LEVEL SECURITY;

CREATE TRIGGER preference_rounds_set_updated_at
  BEFORE UPDATE ON public.preference_rounds
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER preference_submissions_set_updated_at
  BEFORE UPDATE ON public.preference_submissions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER preference_items_set_updated_at
  BEFORE UPDATE ON public.preference_items
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ---------- helpers ----------
CREATE OR REPLACE FUNCTION private.is_selection_officer(_uid uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT private.has_role(_uid, 'super_admin')
      OR private.has_role(_uid, 'staff')
      OR private.has_role(_uid, 'registrar')
      OR private.has_role(_uid, 'student_affairs')
      OR private.has_role(_uid, 'department_head')
      OR private.has_role(_uid, 'dean');
$function$;

REVOKE ALL ON FUNCTION private.is_selection_officer(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.is_selection_officer(uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION private.owns_preference_submission(_uid uuid, _submission_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM public.preference_submissions s
    JOIN public.students st ON st.id = s.student_id
    WHERE s.id = _submission_id AND st.user_id = _uid
  );
$function$;

REVOKE ALL ON FUNCTION private.owns_preference_submission(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.owns_preference_submission(uuid, uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION private.preference_submission_is_editable(_submission_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM public.preference_submissions s
    JOIN public.preference_rounds r ON r.id = s.round_id
    WHERE s.id = _submission_id
      AND s.status = 'draft'
      AND r.status = 'open'
      AND (r.opens_at IS NULL OR r.opens_at <= now())
      AND (r.closes_at IS NULL OR r.closes_at > now())
  );
$function$;

REVOKE ALL ON FUNCTION private.preference_submission_is_editable(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.preference_submission_is_editable(uuid) TO authenticated, service_role;

-- ---------- policies: rounds ----------
CREATE POLICY "Members read non-draft rounds"
  ON public.preference_rounds FOR SELECT TO authenticated
  USING (status <> 'draft' AND private.is_member(auth.uid()));

CREATE POLICY "Officers read all rounds"
  ON public.preference_rounds FOR SELECT TO authenticated
  USING (private.is_selection_officer(auth.uid()));

CREATE POLICY "Officers manage rounds"
  ON public.preference_rounds FOR ALL TO authenticated
  USING (private.is_selection_officer(auth.uid()))
  WITH CHECK (private.is_selection_officer(auth.uid()));

-- ---------- policies: submissions ----------
CREATE POLICY "Students read own submission"
  ON public.preference_submissions FOR SELECT TO authenticated
  USING (private.owns_student_row(auth.uid(), student_id));

CREATE POLICY "Students create own submission while round open"
  ON public.preference_submissions FOR INSERT TO authenticated
  WITH CHECK (
    private.owns_student_row(auth.uid(), student_id)
    AND status = 'draft'
    AND EXISTS (
      SELECT 1 FROM public.preference_rounds r
      WHERE r.id = round_id
        AND r.status = 'open'
        AND (r.opens_at IS NULL OR r.opens_at <= now())
        AND (r.closes_at IS NULL OR r.closes_at > now())
    )
  );

CREATE POLICY "Students update own draft submission"
  ON public.preference_submissions FOR UPDATE TO authenticated
  USING (
    private.owns_student_row(auth.uid(), student_id)
    AND status IN ('draft', 'submitted')
  )
  WITH CHECK (private.owns_student_row(auth.uid(), student_id));

CREATE POLICY "Officers read all submissions"
  ON public.preference_submissions FOR SELECT TO authenticated
  USING (private.is_selection_officer(auth.uid()));

CREATE POLICY "Officers manage submissions"
  ON public.preference_submissions FOR ALL TO authenticated
  USING (private.is_selection_officer(auth.uid()))
  WITH CHECK (private.is_selection_officer(auth.uid()));

-- ---------- policies: items ----------
CREATE POLICY "Students read own items"
  ON public.preference_items FOR SELECT TO authenticated
  USING (private.owns_preference_submission(auth.uid(), submission_id));

CREATE POLICY "Students write own draft items"
  ON public.preference_items FOR INSERT TO authenticated
  WITH CHECK (
    private.owns_preference_submission(auth.uid(), submission_id)
    AND private.preference_submission_is_editable(submission_id)
    AND outcome = 'pending'
  );

CREATE POLICY "Students update own draft items"
  ON public.preference_items FOR UPDATE TO authenticated
  USING (
    private.owns_preference_submission(auth.uid(), submission_id)
    AND private.preference_submission_is_editable(submission_id)
  )
  WITH CHECK (private.owns_preference_submission(auth.uid(), submission_id));

CREATE POLICY "Students delete own draft items"
  ON public.preference_items FOR DELETE TO authenticated
  USING (
    private.owns_preference_submission(auth.uid(), submission_id)
    AND private.preference_submission_is_editable(submission_id)
  );

CREATE POLICY "Officers read all items"
  ON public.preference_items FOR SELECT TO authenticated
  USING (private.is_selection_officer(auth.uid()));

CREATE POLICY "Officers manage items"
  ON public.preference_items FOR ALL TO authenticated
  USING (private.is_selection_officer(auth.uid()))
  WITH CHECK (private.is_selection_officer(auth.uid()));

-- ---------- outcome columns are not student-writable ----------
CREATE OR REPLACE FUNCTION public.protect_preference_outcome_fields()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF current_setting('role', true) = 'service_role'
     OR auth.role() = 'service_role'
     OR current_setting('app.preference_allocating', true) = 'on'
     OR private.is_selection_officer(auth.uid()) THEN
    RETURN NEW;
  END IF;

  NEW.outcome        := OLD.outcome;
  NEW.outcome_reason := OLD.outcome_reason;
  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.protect_preference_outcome_fields() FROM PUBLIC, anon;

CREATE TRIGGER preference_items_protect_outcome
  BEFORE UPDATE ON public.preference_items
  FOR EACH ROW EXECUTE FUNCTION public.protect_preference_outcome_fields();

-- ---------- submission FSM ----------
CREATE OR REPLACE FUNCTION public.assert_preference_submission_transition()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  allowed text[];
BEGIN
  IF NEW.status = OLD.status THEN
    RETURN NEW;
  END IF;

  IF current_setting('role', true) = 'service_role'
     OR auth.role() = 'service_role'
     OR current_setting('app.preference_allocating', true) = 'on' THEN
    RETURN NEW;
  END IF;

  allowed := CASE OLD.status
    WHEN 'draft'        THEN ARRAY['submitted']
    WHEN 'submitted'    THEN ARRAY['draft', 'validated', 'under_review', 'rejected']
    WHEN 'validated'    THEN ARRAY['under_review', 'confirmed', 'rejected']
    WHEN 'under_review' THEN ARRAY['confirmed', 'rejected', 'validated']
    ELSE ARRAY[]::text[]
  END;

  IF NOT (NEW.status::text = ANY (allowed)) THEN
    RAISE EXCEPTION 'ILLEGAL_TRANSITION: % -> %', OLD.status, NEW.status;
  END IF;

  -- Only officers may move a submission past the student's own hand-in.
  IF NEW.status::text <> 'submitted' AND NEW.status::text <> 'draft'
     AND NOT private.is_selection_officer(auth.uid()) THEN
    RAISE EXCEPTION 'forbidden';
  END IF;

  IF NEW.status = 'submitted' THEN
    NEW.submitted_at := COALESCE(NEW.submitted_at, now());
  END IF;
  IF NEW.status IN ('confirmed', 'rejected') THEN
    NEW.decided_at := COALESCE(NEW.decided_at, now());
    NEW.reviewed_by := COALESCE(NEW.reviewed_by, auth.uid());
  END IF;

  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.assert_preference_submission_transition() FROM PUBLIC, anon;

CREATE TRIGGER preference_submissions_assert_transition
  BEFORE UPDATE ON public.preference_submissions
  FOR EACH ROW EXECUTE FUNCTION public.assert_preference_submission_transition();

-- ---------- minimum / maximum preference count at hand-in ----------
CREATE OR REPLACE FUNCTION public.assert_preference_count_on_submit()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  cnt integer;
  r public.preference_rounds;
BEGIN
  IF NEW.status <> 'submitted' OR OLD.status = 'submitted' THEN
    RETURN NEW;
  END IF;

  SELECT * INTO r FROM public.preference_rounds WHERE id = NEW.round_id;
  SELECT count(*) INTO cnt FROM public.preference_items WHERE submission_id = NEW.id;

  IF cnt < r.min_preferences THEN
    RAISE EXCEPTION 'TOO_FEW_PREFERENCES: % < %', cnt, r.min_preferences;
  END IF;
  IF cnt > r.max_preferences THEN
    RAISE EXCEPTION 'TOO_MANY_PREFERENCES: % > %', cnt, r.max_preferences;
  END IF;

  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.assert_preference_count_on_submit() FROM PUBLIC, anon;

CREATE TRIGGER preference_submissions_assert_count
  BEFORE UPDATE ON public.preference_submissions
  FOR EACH ROW EXECUTE FUNCTION public.assert_preference_count_on_submit();

-- ---------- allocation ----------
-- Runs the whole round in one transaction under an advisory lock: two operators
-- pressing "allocate" cannot double-fill a section. Seats are consumed against
-- `course_offerings.capacity`, so capacity finally means something.
CREATE OR REPLACE FUNCTION public.allocate_preference_round(_round_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  actor uuid := auth.uid();
  r public.preference_rounds;
  sub record;
  item record;
  off record;
  taken integer;
  missing text[];
  placed boolean;
  allocated_total integer := 0;
  rejected_total integer := 0;
BEGIN
  IF actor IS NULL OR NOT private.is_selection_officer(actor) THEN
    RAISE EXCEPTION 'forbidden';
  END IF;

  IF NOT pg_try_advisory_xact_lock(hashtext('preference_round:' || _round_id::text)) THEN
    RAISE EXCEPTION 'round_busy';
  END IF;

  SELECT * INTO r FROM public.preference_rounds WHERE id = _round_id FOR UPDATE;
  IF r.id IS NULL THEN
    RAISE EXCEPTION 'not_found';
  END IF;
  IF r.status NOT IN ('closed', 'allocated') THEN
    RAISE EXCEPTION 'ROUND_NOT_CLOSED: %', r.status;
  END IF;

  PERFORM set_config('app.preference_allocating', 'on', true);

  FOR sub IN
    SELECT s.* FROM public.preference_submissions s
    WHERE s.round_id = _round_id
      AND s.status IN ('submitted', 'validated', 'under_review')
    ORDER BY s.submitted_at NULLS LAST, s.created_at
  LOOP
    placed := false;

    FOR item IN
      SELECT * FROM public.preference_items
      WHERE submission_id = sub.id
      ORDER BY rank
    LOOP
      SELECT o.*, c.code AS course_code INTO off
      FROM public.course_offerings o
      JOIN public.courses c ON c.id = o.course_id
      WHERE o.id = item.offering_id
      FOR UPDATE OF o;

      IF off.id IS NULL THEN
        UPDATE public.preference_items
           SET outcome = 'rejected', outcome_reason = 'OFFERING_MISSING'
         WHERE id = item.id;
        CONTINUE;
      END IF;

      IF placed THEN
        UPDATE public.preference_items
           SET outcome = 'waitlisted', outcome_reason = 'LOWER_PREFERENCE'
         WHERE id = item.id;
        CONTINUE;
      END IF;

      IF off.enrollment_status <> 'open' THEN
        UPDATE public.preference_items
           SET outcome = 'rejected', outcome_reason = 'SECTION_' || upper(off.enrollment_status::text)
         WHERE id = item.id;
        CONTINUE;
      END IF;

      -- Already enrolled in this course this term: treat as satisfied.
      IF EXISTS (
        SELECT 1 FROM public.enrollments e
        WHERE e.student_id = sub.student_id
          AND e.course_id = off.course_id
          AND e.term_id = off.term_id
      ) THEN
        UPDATE public.preference_items
           SET outcome = 'allocated', outcome_reason = 'ALREADY_ENROLLED'
         WHERE id = item.id;
        placed := true;
        allocated_total := allocated_total + 1;
        CONTINUE;
      END IF;

      missing := public.unmet_prerequisites(sub.student_id, off.course_id);
      IF array_length(missing, 1) > 0 THEN
        UPDATE public.preference_items
           SET outcome = 'rejected',
               outcome_reason = 'PREREQUISITES_NOT_MET: ' || array_to_string(missing, ', ')
         WHERE id = item.id;
        CONTINUE;
      END IF;

      SELECT count(*) INTO taken
      FROM public.enrollments e
      WHERE e.course_id = off.course_id AND e.term_id = off.term_id;

      IF taken >= off.capacity THEN
        UPDATE public.preference_items
           SET outcome = 'waitlisted', outcome_reason = 'SECTION_FULL'
         WHERE id = item.id;
        CONTINUE;
      END IF;

      INSERT INTO public.enrollments (student_id, course_id, term_id)
      VALUES (sub.student_id, off.course_id, off.term_id);

      UPDATE public.course_offerings
         SET enrolled_count = taken + 1,
             enrollment_status = CASE WHEN taken + 1 >= capacity
                                      THEN 'closed'::public.offering_enrollment_status
                                      ELSE enrollment_status END
       WHERE id = off.id;

      UPDATE public.preference_items
         SET outcome = 'allocated', outcome_reason = NULL
       WHERE id = item.id;

      placed := true;
      allocated_total := allocated_total + 1;
    END LOOP;

    IF placed THEN
      UPDATE public.preference_submissions
         SET status = 'confirmed', decided_at = now(), reviewed_by = actor,
             validation_errors = '[]'::jsonb
       WHERE id = sub.id;
    ELSE
      rejected_total := rejected_total + 1;
      UPDATE public.preference_submissions
         SET status = 'rejected', decided_at = now(), reviewed_by = actor,
             review_note = COALESCE(review_note, 'NO_ELIGIBLE_PREFERENCE')
       WHERE id = sub.id;
    END IF;
  END LOOP;

  UPDATE public.preference_rounds
     SET status = 'allocated', allocated_at = now()
   WHERE id = _round_id;

  PERFORM set_config('app.preference_allocating', 'off', true);

  INSERT INTO public.audit_log (actor_id, action, entity, entity_id, metadata)
  VALUES (actor, 'preference_round.allocated', 'preference_rounds', _round_id,
          jsonb_build_object('confirmed', allocated_total, 'rejected', rejected_total));

  RETURN jsonb_build_object('ok', true, 'confirmed', allocated_total, 'rejected', rejected_total);
END;
$function$;

REVOKE ALL ON FUNCTION public.allocate_preference_round(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.allocate_preference_round(uuid) TO authenticated, service_role;

-- ---------- phone in the change workflow ----------
CREATE OR REPLACE FUNCTION public.decide_profile_change(_request_id uuid, _approve boolean, _note text DEFAULT NULL::text)
 RETURNS data_change_requests
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  actor uuid := auth.uid();
  req public.data_change_requests;
  old_value text;
BEGIN
  IF actor IS NULL THEN
    RAISE EXCEPTION 'forbidden';
  END IF;

  IF NOT (
    private.has_role(actor, 'super_admin')
    OR private.has_role(actor, 'staff')
    OR private.has_role(actor, 'student_affairs')
  ) THEN
    RAISE EXCEPTION 'forbidden';
  END IF;

  SELECT * INTO req
  FROM public.data_change_requests
  WHERE id = _request_id
  FOR UPDATE;

  IF req.id IS NULL THEN
    RAISE EXCEPTION 'not_found';
  END IF;
  IF req.status <> 'pending' THEN
    RAISE EXCEPTION 'already_decided';
  END IF;

  IF _approve THEN
    PERFORM set_config('app.profile_change_approved', 'on', true);

    IF req.field = 'full_name_ar' THEN
      SELECT full_name_ar INTO old_value FROM public.profiles WHERE id = req.user_id;
      UPDATE public.profiles SET full_name_ar = req.requested_value WHERE id = req.user_id;
    ELSIF req.field = 'full_name_en' THEN
      SELECT full_name_en INTO old_value FROM public.profiles WHERE id = req.user_id;
      UPDATE public.profiles SET full_name_en = req.requested_value WHERE id = req.user_id;
    ELSIF req.field = 'email' THEN
      SELECT email INTO old_value FROM public.profiles WHERE id = req.user_id;
      UPDATE public.profiles SET email = req.requested_value WHERE id = req.user_id;
    ELSIF req.field = 'phone' THEN
      SELECT phone INTO old_value FROM public.profiles WHERE id = req.user_id;
      UPDATE public.profiles SET phone = req.requested_value WHERE id = req.user_id;
    END IF;

    PERFORM set_config('app.profile_change_approved', 'off', true);
  END IF;

  UPDATE public.data_change_requests
     SET status = CASE WHEN _approve THEN 'approved'::public.data_change_status
                       ELSE 'rejected'::public.data_change_status END,
         reviewed_by = actor,
         review_note = _note,
         decided_at = now()
   WHERE id = _request_id
   RETURNING * INTO req;

  INSERT INTO public.audit_log (actor_id, action, entity, entity_id, metadata)
  VALUES (
    actor,
    CASE WHEN _approve THEN 'profile.change.approve' ELSE 'profile.change.reject' END,
    'data_change_requests',
    _request_id,
    jsonb_build_object(
      'user_id', req.user_id,
      'field', req.field,
      'old_value', old_value,
      'new_value', req.requested_value,
      'note', _note
    )
  );

  RETURN req;
END;
$function$;