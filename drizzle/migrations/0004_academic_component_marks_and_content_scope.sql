CREATE TABLE public.enrollment_marks (
 enrollment_id uuid PRIMARY KEY REFERENCES public.enrollments(id) ON DELETE CASCADE,
 practical_max numeric NOT NULL,
 practical_score numeric,
 theoretical_max numeric NOT NULL,
 theoretical_score numeric,
 total numeric GENERATED ALWAYS AS (CASE WHEN practical_score IS NOT NULL AND theoretical_score IS NOT NULL THEN practical_score + theoretical_score END) STORED,
 released boolean NOT NULL DEFAULT false,
 updated_by uuid REFERENCES public.profiles(id),
 updated_at timestamptz NOT NULL DEFAULT now(),
 CONSTRAINT component_maxima CHECK (practical_max >= 0 AND theoretical_max >= 0 AND practical_max + theoretical_max = 100),
 CONSTRAINT practical_bounds CHECK (practical_score IS NULL OR practical_score BETWEEN 0 AND practical_max),
 CONSTRAINT theoretical_bounds CHECK (theoretical_score IS NULL OR theoretical_score BETWEEN 0 AND theoretical_max),
 CONSTRAINT release_complete CHECK (NOT released OR (practical_score IS NOT NULL AND theoretical_score IS NOT NULL))
);
GRANT SELECT, INSERT, UPDATE ON public.enrollment_marks TO authenticated;
GRANT ALL ON public.enrollment_marks TO service_role;
ALTER TABLE public.enrollment_marks ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Course graders manage component marks" ON public.enrollment_marks FOR ALL TO authenticated USING (EXISTS (SELECT 1 FROM public.enrollments e WHERE e.id=enrollment_id AND private.can_grade_course(auth.uid(),e.course_id))) WITH CHECK (EXISTS (SELECT 1 FROM public.enrollments e WHERE e.id=enrollment_id AND private.can_grade_course(auth.uid(),e.course_id)));
CREATE POLICY "Students read released component marks" ON public.enrollment_marks FOR SELECT TO authenticated USING (released AND EXISTS (SELECT 1 FROM public.enrollments e JOIN public.students s ON s.id=e.student_id WHERE e.id=enrollment_id AND s.user_id=auth.uid()));
ALTER TABLE public.course_content ADD COLUMN term_id uuid REFERENCES public.academic_terms(id), ADD COLUMN target_student_ids uuid[];
ALTER TABLE public.assignments ADD COLUMN term_id uuid REFERENCES public.academic_terms(id), ADD COLUMN target_student_ids uuid[];
CREATE INDEX course_content_term ON public.course_content(course_id,term_id);
CREATE INDEX assignments_term ON public.assignments(course_id,term_id);
CREATE FUNCTION public.can_read_learning_scope(_course uuid, _term uuid, _targets uuid[]) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT private.can_grade_course(auth.uid(),_course) OR EXISTS (
 SELECT 1 FROM public.enrollments e JOIN public.students s ON s.id=e.student_id
 WHERE s.user_id=auth.uid() AND e.course_id=_course AND (_term IS NULL OR e.term_id=_term)
 AND (_targets IS NULL OR s.id=ANY(_targets)));
$$;
REVOKE ALL ON FUNCTION public.can_read_learning_scope(uuid,uuid,uuid[]) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.can_read_learning_scope(uuid,uuid,uuid[]) TO authenticated,service_role;
CREATE POLICY "Scope lesson reads" ON public.course_content AS RESTRICTIVE FOR SELECT TO authenticated USING (public.can_read_learning_scope(course_id,term_id,target_student_ids));
CREATE POLICY "Scope assignment reads" ON public.assignments AS RESTRICTIVE FOR SELECT TO authenticated USING (public.can_read_learning_scope(course_id,term_id,target_student_ids));
CREATE FUNCTION public.validate_learning_scope() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
 BEGIN
 IF NEW.target_student_ids IS NOT NULL THEN
 IF NEW.term_id IS NULL OR cardinality(NEW.target_student_ids)=0 THEN RAISE EXCEPTION 'Student targeting requires a term and at least one student'; END IF;
 IF EXISTS (SELECT 1 FROM unnest(NEW.target_student_ids) target WHERE NOT EXISTS (SELECT 1 FROM public.enrollments e WHERE e.student_id=target AND e.course_id=NEW.course_id AND e.term_id=NEW.term_id)) THEN RAISE EXCEPTION 'Target student is not enrolled in this course and term'; END IF;
 END IF;
 RETURN NEW;
 END;
$$;
REVOKE ALL ON FUNCTION public.validate_learning_scope() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER validate_lesson_scope BEFORE INSERT OR UPDATE ON public.course_content FOR EACH ROW EXECUTE FUNCTION public.validate_learning_scope();
CREATE TRIGGER validate_assignment_scope BEFORE INSERT OR UPDATE ON public.assignments FOR EACH ROW EXECUTE FUNCTION public.validate_learning_scope();