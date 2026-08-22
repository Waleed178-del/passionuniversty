CREATE TABLE public.lesson_progress (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  content_id uuid NOT NULL REFERENCES public.course_content(id) ON DELETE CASCADE,
  state text NOT NULL DEFAULT 'in_progress' CHECK (state IN ('not_started', 'in_progress', 'completed')),
  position_seconds integer NOT NULL DEFAULT 0 CHECK (position_seconds >= 0),
  started_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (student_id, content_id)
);

GRANT SELECT, INSERT, UPDATE ON public.lesson_progress TO authenticated;
GRANT ALL ON public.lesson_progress TO service_role;

ALTER TABLE public.lesson_progress ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Students manage their own progress"
ON public.lesson_progress
FOR ALL
TO authenticated
USING (student_id IN (SELECT s.id FROM public.students s WHERE s.user_id = auth.uid()))
WITH CHECK (student_id IN (SELECT s.id FROM public.students s WHERE s.user_id = auth.uid()));

CREATE POLICY "Instructors read progress in their courses"
ON public.lesson_progress
FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM public.course_content cc
    WHERE cc.id = lesson_progress.content_id
      AND private.is_instructor_of_course(auth.uid(), cc.course_id)
  )
);

CREATE POLICY "Staff read all progress"
ON public.lesson_progress
FOR SELECT
TO authenticated
USING (
  private.has_role(auth.uid(), 'staff'::public.app_role)
  OR private.has_role(auth.uid(), 'super_admin'::public.app_role)
);

CREATE INDEX lesson_progress_content_idx ON public.lesson_progress (content_id);

CREATE TRIGGER lesson_progress_set_updated_at
  BEFORE UPDATE ON public.lesson_progress
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Completion timestamp is derived from the state, never trusted from the client.
CREATE OR REPLACE FUNCTION public.stamp_lesson_completion()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $func$
BEGIN
  IF NEW.state = 'completed' AND NEW.completed_at IS NULL THEN
    NEW.completed_at := now();
  ELSIF NEW.state <> 'completed' THEN
    NEW.completed_at := NULL;
  END IF;
  RETURN NEW;
END;
$func$;

CREATE TRIGGER lesson_progress_stamp_completion
  BEFORE INSERT OR UPDATE ON public.lesson_progress
  FOR EACH ROW EXECUTE FUNCTION public.stamp_lesson_completion();