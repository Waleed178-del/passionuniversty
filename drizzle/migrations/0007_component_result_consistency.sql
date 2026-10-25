CREATE FUNCTION public.component_result_sync() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
UPDATE public.enrollments SET grade=CASE WHEN NEW.released THEN NEW.total END, computed_total=CASE WHEN NEW.released THEN NEW.total END, grade_letter=NULL, final_released=NEW.released, computed_at=now() WHERE id=NEW.enrollment_id;
RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.component_result_sync() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER sync_component_result AFTER INSERT OR UPDATE ON public.enrollment_marks FOR EACH ROW EXECUTE FUNCTION public.component_result_sync();
CREATE FUNCTION public.enrollment_passed(_enrollment uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
SELECT CASE WHEN m.enrollment_id IS NOT NULL THEN m.released AND m.total >= 60 ELSE e.grade_code='P' OR (e.grade_code IS NULL AND e.grade >= 50) END FROM public.enrollments e LEFT JOIN public.enrollment_marks m ON m.enrollment_id=e.id WHERE e.id=_enrollment;
$$;
REVOKE ALL ON FUNCTION public.enrollment_passed(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.enrollment_passed(uuid) TO authenticated,service_role;
CREATE OR REPLACE FUNCTION public.student_credits_earned(_student_id uuid) RETURNS integer LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
SELECT COALESCE(SUM(c.credits),0)::int FROM public.enrollments e JOIN public.courses c ON c.id=e.course_id WHERE e.student_id=_student_id AND public.enrollment_passed(e.id);
$$;
DO $migration$
DECLARE definition text;
BEGIN
SELECT pg_get_functiondef('public.unmet_prerequisites(uuid,uuid)'::regprocedure) INTO definition;
definition := replace(definition, 'e.grade_code = ''P''
            OR (e.grade_code IS NULL AND e.grade IS NOT NULL AND e.grade >= 50)', 'public.enrollment_passed(e.id)');
IF definition NOT LIKE '%public.enrollment_passed(e.id)%' THEN RAISE EXCEPTION 'prerequisite replacement did not match'; END IF;
EXECUTE definition;
END;
$migration$;