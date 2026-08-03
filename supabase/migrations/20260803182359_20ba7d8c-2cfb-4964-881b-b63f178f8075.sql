CREATE OR REPLACE FUNCTION public.grade_points_for_letter(_letter text)
RETURNS numeric
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  SELECT CASE _letter
    WHEN 'A+' THEN 4.0 WHEN 'A' THEN 4.0 WHEN 'A-' THEN 3.7
    WHEN 'B+' THEN 3.3 WHEN 'B' THEN 3.0 WHEN 'B-' THEN 2.7
    WHEN 'C+' THEN 2.3 WHEN 'C' THEN 2.0 WHEN 'C-' THEN 1.7
    WHEN 'D+' THEN 1.3 WHEN 'D' THEN 1.0 WHEN 'F' THEN 0.0
    ELSE 0.0 END;
$$;

-- These are internal helpers for the enrollment guard only. The app computes
-- eligibility in application code, so no client role needs EXECUTE.
REVOKE ALL ON FUNCTION public.unmet_prerequisites(uuid, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.student_credits_earned(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.grade_points_for_letter(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.enforce_prerequisites() FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.unmet_prerequisites(uuid, uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.student_credits_earned(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.grade_points_for_letter(text) TO service_role;