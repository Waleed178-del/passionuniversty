-- 1. Replace over-broad media read policy
DROP POLICY IF EXISTS "Signed-in users read media" ON storage.objects;

CREATE POLICY "Scoped media read" ON storage.objects
FOR SELECT TO authenticated
USING (
  bucket_id = 'media'
  AND (
    private.has_role(auth.uid(), 'staff'::app_role)
    OR private.has_role(auth.uid(), 'teacher'::app_role)
    OR private.has_role(auth.uid(), 'super_admin'::app_role)
    OR owner = auth.uid()
    -- public website / CMS imagery
    OR (storage.foldername(name))[1] = 'cms'
    -- course material: only for students enrolled in that course
    OR (
      (storage.foldername(name))[1] = 'course'
      AND EXISTS (
        SELECT 1
        FROM public.enrollments e
        JOIN public.students s ON s.id = e.student_id
        WHERE s.user_id = auth.uid()
          AND e.course_id::text = (storage.foldername(name))[2]
      )
    )
  )
);

-- 2. Teachers no longer read every student's private documents
DROP POLICY IF EXISTS "Users read own private docs" ON storage.objects;

CREATE POLICY "Users read own private docs" ON storage.objects
FOR SELECT TO authenticated
USING (
  bucket_id = 'private-docs'
  AND (
    (storage.foldername(name))[1] = auth.uid()::text
    OR private.has_role(auth.uid(), 'staff'::app_role)
    OR private.has_role(auth.uid(), 'super_admin'::app_role)
  )
);

-- 3. Avatars bucket: readable by any signed-in user, writable only by owner
CREATE POLICY "Signed-in users read avatars" ON storage.objects
FOR SELECT TO authenticated
USING (bucket_id = 'avatars');

CREATE POLICY "Users upload own avatar" ON storage.objects
FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'avatars' AND (storage.foldername(name))[1] = auth.uid()::text);

CREATE POLICY "Users update own avatar" ON storage.objects
FOR UPDATE TO authenticated
USING (bucket_id = 'avatars' AND (storage.foldername(name))[1] = auth.uid()::text);

CREATE POLICY "Users delete own avatar" ON storage.objects
FOR DELETE TO authenticated
USING (bucket_id = 'avatars' AND (storage.foldername(name))[1] = auth.uid()::text);

-- 4. AI usage ledger for rate limiting
CREATE TABLE public.ai_usage (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES auth.users ON DELETE CASCADE,
  prompt_chars integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT ON public.ai_usage TO authenticated;
GRANT ALL ON public.ai_usage TO service_role;

ALTER TABLE public.ai_usage ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users read own ai usage" ON public.ai_usage
FOR SELECT TO authenticated
USING (user_id = auth.uid() OR private.has_role(auth.uid(), 'super_admin'::app_role));

CREATE INDEX ai_usage_user_created_idx ON public.ai_usage (user_id, created_at DESC);
