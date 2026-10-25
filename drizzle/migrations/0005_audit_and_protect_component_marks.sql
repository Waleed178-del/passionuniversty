CREATE FUNCTION public.audit_component_marks() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
INSERT INTO public.audit_log(actor_id,action,entity,entity_id,metadata) VALUES (auth.uid(),'enrollment.component_marks.save','enrollments',NEW.enrollment_id,jsonb_build_object('practical_max',NEW.practical_max,'practical_score',NEW.practical_score,'theoretical_max',NEW.theoretical_max,'theoretical_score',NEW.theoretical_score,'total',NEW.total,'released',NEW.released));
RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.audit_component_marks() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER audit_component_marks AFTER INSERT OR UPDATE ON public.enrollment_marks FOR EACH ROW EXECUTE FUNCTION public.audit_component_marks();
CREATE FUNCTION public.protect_component_marks() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
IF EXISTS (SELECT 1 FROM public.enrollments WHERE id=NEW.enrollment_id AND grade_code IS NOT NULL) THEN RAISE EXCEPTION 'special_grade_active'; END IF;
NEW.updated_by := auth.uid(); NEW.updated_at := now();
RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.protect_component_marks() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER protect_component_marks BEFORE INSERT OR UPDATE ON public.enrollment_marks FOR EACH ROW EXECUTE FUNCTION public.protect_component_marks();
CREATE POLICY "Scoped assignment submissions" ON public.assignment_submissions AS RESTRICTIVE FOR INSERT TO authenticated WITH CHECK (EXISTS (SELECT 1 FROM public.assignments a WHERE a.id=assignment_id AND public.can_read_learning_scope(a.course_id,a.term_id,a.target_student_ids)));