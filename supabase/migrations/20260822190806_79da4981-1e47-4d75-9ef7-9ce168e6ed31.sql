ALTER TABLE public.requests ADD COLUMN IF NOT EXISTS escalated_at timestamptz;

CREATE INDEX IF NOT EXISTS requests_sla_open_idx
  ON public.requests (due_at)
  WHERE status IN ('open', 'in_review') AND due_at IS NOT NULL;

CREATE OR REPLACE FUNCTION public.enroll_student_atomic(
  _student_id uuid,
  _course_id uuid,
  _term_id uuid,
  _actor uuid,
  _overridden boolean DEFAULT false,
  _override_reason text DEFAULT NULL,
  _missing text[] DEFAULT '{}'
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _id uuid;
BEGIN
  INSERT INTO public.enrollments (student_id, course_id, term_id)
  VALUES (_student_id, _course_id, _term_id)
  RETURNING id INTO _id;

  INSERT INTO public.audit_log (actor_id, action, entity, entity_id, metadata)
  VALUES (
    _actor,
    'enrollments.create',
    'enrollments',
    _id,
    jsonb_build_object(
      'student_id', _student_id,
      'course_id', _course_id,
      'term_id', _term_id,
      'prerequisite_override', _overridden,
      'override_reason', _override_reason,
      'missing', to_jsonb(_missing)
    )
  );

  RETURN _id;
END;
$$;

REVOKE ALL ON FUNCTION public.enroll_student_atomic(uuid, uuid, uuid, uuid, boolean, text, text[]) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.enroll_student_atomic(uuid, uuid, uuid, uuid, boolean, text, text[]) FROM anon;
REVOKE ALL ON FUNCTION public.enroll_student_atomic(uuid, uuid, uuid, uuid, boolean, text, text[]) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.enroll_student_atomic(uuid, uuid, uuid, uuid, boolean, text, text[]) TO service_role;