CREATE TABLE public.announcements (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  author_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  audience text NOT NULL CHECK (audience IN ('course', 'all_students')),
  course_id uuid REFERENCES public.courses(id) ON DELETE CASCADE,
  term_id uuid REFERENCES public.academic_terms(id) ON DELETE SET NULL,
  title_ar text NOT NULL,
  title_en text NOT NULL,
  body_ar text NOT NULL,
  body_en text NOT NULL,
  reply_allowed boolean NOT NULL DEFAULT false,
  publish_at timestamp with time zone NOT NULL DEFAULT now(),
  expires_at timestamp with time zone,
  notified_at timestamp with time zone,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT announcements_course_required CHECK (audience <> 'course' OR course_id IS NOT NULL),
  CONSTRAINT announcements_window CHECK (expires_at IS NULL OR expires_at > publish_at)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.announcements TO authenticated;
GRANT ALL ON public.announcements TO service_role;

ALTER TABLE public.announcements ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authors and admins manage announcements"
ON public.announcements FOR ALL TO authenticated
USING (
  private.is_account_admin(auth.uid())
  OR (
    author_id = auth.uid()
    AND course_id IS NOT NULL
    AND private.is_instructor_of_course(auth.uid(), course_id)
  )
)
WITH CHECK (
  private.is_account_admin(auth.uid())
  OR (
    author_id = auth.uid()
    AND audience = 'course'
    AND course_id IS NOT NULL
    AND private.is_instructor_of_course(auth.uid(), course_id)
  )
);

CREATE POLICY "Members read published announcements"
ON public.announcements FOR SELECT TO authenticated
USING (
  private.is_approved(auth.uid())
  AND publish_at <= now()
  AND (expires_at IS NULL OR expires_at > now())
  AND (
    audience = 'all_students'
    OR (course_id IS NOT NULL AND private.is_enrolled_in_course(auth.uid(), course_id))
    OR (course_id IS NOT NULL AND private.is_instructor_of_course(auth.uid(), course_id))
  )
);

CREATE TRIGGER announcements_set_updated_at
BEFORE UPDATE ON public.announcements
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE INDEX announcements_course_publish_idx
  ON public.announcements (course_id, publish_at DESC);

CREATE INDEX announcements_pending_fanout_idx
  ON public.announcements (publish_at)
  WHERE notified_at IS NULL;