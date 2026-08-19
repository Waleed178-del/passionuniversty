-- 1) Intake reviewer helper: server-side only.
REVOKE EXECUTE ON FUNCTION public.is_intake_reviewer(uuid) FROM PUBLIC, anon, authenticated;

-- 2) allocate_preference_round: accept an explicit actor so it can run as the
-- service role from a verified server function; still authorises that actor.
CREATE OR REPLACE FUNCTION public.allocate_preference_round(_round_id uuid, _actor uuid DEFAULT NULL)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  actor uuid := COALESCE(_actor, auth.uid());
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

DROP FUNCTION IF EXISTS public.allocate_preference_round(uuid);

REVOKE EXECUTE ON FUNCTION public.allocate_preference_round(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.allocate_preference_round(uuid, uuid) TO service_role;

-- 3) decide_profile_change: same treatment.
CREATE OR REPLACE FUNCTION public.decide_profile_change(_request_id uuid, _approve boolean, _note text DEFAULT NULL::text, _actor uuid DEFAULT NULL)
 RETURNS data_change_requests
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  actor uuid := COALESCE(_actor, auth.uid());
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

DROP FUNCTION IF EXISTS public.decide_profile_change(uuid, boolean, text);

REVOKE EXECUTE ON FUNCTION public.decide_profile_change(uuid, boolean, text, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.decide_profile_change(uuid, boolean, text, uuid) TO service_role;