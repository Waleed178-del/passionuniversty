CREATE TABLE public.announcement_threads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  announcement_id uuid NOT NULL REFERENCES public.announcements(id) ON DELETE CASCADE,
  student_user_id uuid NOT NULL,
  conversation_id uuid NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (announcement_id, student_user_id)
);

GRANT SELECT ON public.announcement_threads TO authenticated;
GRANT ALL ON public.announcement_threads TO service_role;

ALTER TABLE public.announcement_threads ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Owner author and admins read announcement threads"
ON public.announcement_threads
FOR SELECT
TO authenticated
USING (
  student_user_id = auth.uid()
  OR EXISTS (
    SELECT 1 FROM public.announcements a
    WHERE a.id = announcement_threads.announcement_id
      AND a.author_id = auth.uid()
  )
  OR EXISTS (
    SELECT 1 FROM public.user_roles ur
    WHERE ur.user_id = auth.uid()
      AND ur.role IN ('super_admin', 'admin')
  )
);

CREATE INDEX announcement_threads_announcement_idx
  ON public.announcement_threads (announcement_id, created_at DESC);

CREATE TRIGGER announcement_threads_touch
  BEFORE UPDATE ON public.announcement_threads
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();