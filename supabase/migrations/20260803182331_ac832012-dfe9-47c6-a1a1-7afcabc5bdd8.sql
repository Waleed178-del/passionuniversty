-- Credits a student has actually earned (passed courses and P grades).
CREATE OR REPLACE FUNCTION public.student_credits_earned(_student_id uuid)
RETURNS integer
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(SUM(c.credits), 0)::int
  FROM public.enrollments e
  JOIN public.courses c ON c.id = e.course_id
  WHERE e.student_id = _student_id
    AND (
      e.grade_code = 'P'
      OR (e.grade_code IS NULL AND e.grade IS NOT NULL AND e.grade >= 50)
    );
$$;

-- Courses the student has passed, with the grade points they earned.
CREATE OR REPLACE FUNCTION public.grade_points_for_letter(_letter text)
RETURNS numeric
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT CASE _letter
    WHEN 'A+' THEN 4.0 WHEN 'A' THEN 4.0 WHEN 'A-' THEN 3.7
    WHEN 'B+' THEN 3.3 WHEN 'B' THEN 3.0 WHEN 'B-' THEN 2.7
    WHEN 'C+' THEN 2.3 WHEN 'C' THEN 2.0 WHEN 'C-' THEN 1.7
    WHEN 'D+' THEN 1.3 WHEN 'D' THEN 1.0 WHEN 'F' THEN 0.0
    ELSE 0.0 END;
$$;

-- Returns the course codes a student is still missing before taking _course_id.
-- An empty array means every prerequisite group is satisfied.
CREATE OR REPLACE FUNCTION public.unmet_prerequisites(_student_id uuid, _course_id uuid)
RETURNS text[]
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  g record;
  item record;
  ok boolean;
  any_ok boolean;
  item_ok boolean;
  missing text[] := ARRAY[]::text[];
  credits integer;
  standing integer;
BEGIN
  credits := public.student_credits_earned(_student_id);

  SELECT COUNT(DISTINCT e.term_id)::int INTO standing
  FROM public.enrollments e WHERE e.student_id = _student_id;

  FOR g IN
    SELECT * FROM public.prerequisite_groups
    WHERE course_id = _course_id ORDER BY position
  LOOP
    ok := true;
    any_ok := false;

    FOR item IN
      SELECT i.*, c.code
      FROM public.prerequisite_group_items i
      JOIN public.courses c ON c.id = i.prerequisite_course_id
      WHERE i.group_id = g.id
    LOOP
      SELECT EXISTS (
        SELECT 1 FROM public.enrollments e
        WHERE e.student_id = _student_id
          AND e.course_id = item.prerequisite_course_id
          AND (
            e.grade_code = 'P'
            OR (e.grade_code IS NULL AND e.grade IS NOT NULL AND e.grade >= 50)
          )
          AND (
            item.min_grade_letter IS NULL
            OR (
              e.grade_letter IS NOT NULL
              AND public.grade_points_for_letter(e.grade_letter)
                  >= public.grade_points_for_letter(item.min_grade_letter)
            )
          )
      ) INTO item_ok;

      -- A corequisite may simply be running at the same time.
      IF NOT item_ok AND item.is_corequisite THEN
        SELECT EXISTS (
          SELECT 1 FROM public.enrollments e
          WHERE e.student_id = _student_id
            AND e.course_id = item.prerequisite_course_id
        ) INTO item_ok;
      END IF;

      IF item_ok THEN
        any_ok := true;
      ELSE
        ok := false;
        missing := array_append(missing, item.code);
      END IF;
    END LOOP;

    IF g.logic = 'any' THEN
      ok := any_ok OR NOT EXISTS (
        SELECT 1 FROM public.prerequisite_group_items WHERE group_id = g.id
      );
    END IF;

    IF g.min_credits_completed IS NOT NULL AND credits < g.min_credits_completed THEN
      ok := false;
      missing := array_append(missing, g.min_credits_completed || ' credits');
    END IF;

    IF g.min_standing_term IS NOT NULL AND COALESCE(standing, 0) < g.min_standing_term THEN
      ok := false;
      missing := array_append(missing, 'term ' || g.min_standing_term || ' standing');
    END IF;

    IF ok THEN
      -- Group satisfied: nothing from it should be reported as missing.
      missing := (
        SELECT COALESCE(array_agg(m), ARRAY[]::text[])
        FROM unnest(missing) AS m
        WHERE m NOT IN (
          SELECT c.code FROM public.prerequisite_group_items i
          JOIN public.courses c ON c.id = i.prerequisite_course_id
          WHERE i.group_id = g.id
        )
      );
    END IF;
  END LOOP;

  RETURN (SELECT COALESCE(array_agg(DISTINCT m), ARRAY[]::text[]) FROM unnest(missing) AS m);
END;
$$;

-- Hard block: refuse the enrollment when prerequisites are unmet.
-- Privileged code (service_role) bypasses the guard so a registrar can waive it.
CREATE OR REPLACE FUNCTION public.enforce_prerequisites()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  missing text[];
BEGIN
  IF current_setting('role', true) = 'service_role' OR auth.role() = 'service_role' THEN
    RETURN NEW;
  END IF;

  missing := public.unmet_prerequisites(NEW.student_id, NEW.course_id);

  IF array_length(missing, 1) > 0 THEN
    RAISE EXCEPTION 'PREREQUISITES_NOT_MET: %', array_to_string(missing, ', ');
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS enrollments_enforce_prerequisites ON public.enrollments;
CREATE TRIGGER enrollments_enforce_prerequisites
BEFORE INSERT ON public.enrollments
FOR EACH ROW EXECUTE FUNCTION public.enforce_prerequisites();

GRANT EXECUTE ON FUNCTION public.unmet_prerequisites(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.student_credits_earned(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.grade_points_for_letter(text) TO authenticated;