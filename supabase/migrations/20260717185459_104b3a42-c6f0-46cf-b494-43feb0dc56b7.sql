
-- Prevent students from setting grading fields when submitting assignments
DROP POLICY IF EXISTS "Students insert own submissions" ON public.assignment_submissions;
CREATE POLICY "Students insert own submissions" ON public.assignment_submissions
FOR INSERT TO authenticated
WITH CHECK (
  student_id IN (SELECT id FROM public.students WHERE user_id = auth.uid())
  AND score IS NULL
  AND feedback IS NULL
  AND graded_by IS NULL
  AND graded_at IS NULL
);

-- Enforce exam time window + not-yet-submitted on attempt updates
DROP POLICY IF EXISTS "Students update own unlocked attempts" ON public.exam_attempts;
CREATE POLICY "Students update own unlocked attempts" ON public.exam_attempts
FOR UPDATE TO authenticated
USING (
  student_id IN (SELECT id FROM public.students WHERE user_id = auth.uid())
  AND submitted_at IS NULL
  AND EXISTS (
    SELECT 1 FROM public.exams e
    WHERE e.id = exam_attempts.exam_id
      AND (e.starts_at IS NULL OR e.starts_at <= now())
      AND (e.ends_at IS NULL OR e.ends_at >= now())
  )
)
WITH CHECK (
  student_id IN (SELECT id FROM public.students WHERE user_id = auth.uid())
  AND EXISTS (
    SELECT 1 FROM public.exams e
    WHERE e.id = exam_attempts.exam_id
      AND (e.starts_at IS NULL OR e.starts_at <= now())
      AND (e.ends_at IS NULL OR e.ends_at >= now())
  )
);
