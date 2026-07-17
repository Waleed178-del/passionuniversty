
DROP VIEW IF EXISTS public.content_visibility;
CREATE VIEW public.content_visibility
  WITH (security_invoker = true) AS
SELECT s.user_id AS student_user_id, s.id AS student_id, e.course_id
FROM public.enrollments e JOIN public.students s ON s.id = e.student_id;
GRANT SELECT ON public.content_visibility TO authenticated;
