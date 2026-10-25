CREATE FUNCTION public.protect_component_result_projection() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE marks public.enrollment_marks;
BEGIN
SELECT * INTO marks FROM public.enrollment_marks WHERE enrollment_id=NEW.id;
IF FOUND THEN
NEW.grade := CASE WHEN marks.released THEN marks.total END;
NEW.computed_total := CASE WHEN marks.released THEN marks.total END;
NEW.grade_letter := NULL;
NEW.final_released := marks.released;
IF NEW.grade_code IS DISTINCT FROM OLD.grade_code THEN RAISE EXCEPTION 'component_grade_active'; END IF;
END IF;
RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.protect_component_result_projection() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER protect_component_result_projection BEFORE UPDATE ON public.enrollments FOR EACH ROW EXECUTE FUNCTION public.protect_component_result_projection();