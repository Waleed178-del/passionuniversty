DROP POLICY IF EXISTS "Scoped media read" ON storage.objects;
CREATE POLICY "Scoped media read" ON storage.objects FOR SELECT TO authenticated
USING (
  bucket_id = 'media' AND (
    private.has_role(auth.uid(), 'staff'::app_role)
    OR private.has_role(auth.uid(), 'super_admin'::app_role)
    OR owner = auth.uid()
    OR (
      (storage.foldername(name))[1] = 'cms'
      AND EXISTS (
        SELECT 1 FROM public.media_assets m
        WHERE (m.bucket_path = objects.name OR m.bucket_path = ('media::' || objects.name))
          AND private.is_published_media_reference(m.id, m.bucket_path)
      )
    )
    OR (
      (storage.foldername(name))[1] = 'course'
      AND private.uuid_or_null((storage.foldername(name))[2]) IS NOT NULL
      AND (
        private.is_instructor_of_course(auth.uid(), private.uuid_or_null((storage.foldername(name))[2]))
        OR private.is_enrolled_in_course(auth.uid(), private.uuid_or_null((storage.foldername(name))[2]))
      )
    )
  )
);

DROP POLICY IF EXISTS "Anyone can submit a contact message" ON public.contact_messages;
CREATE POLICY "Anyone can submit a contact message" ON public.contact_messages FOR INSERT TO anon, authenticated
WITH CHECK (
  char_length(btrim(name)) BETWEEN 1 AND 200
  AND char_length(email) BETWEEN 3 AND 320
  AND email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'
  AND (subject IS NULL OR char_length(subject) <= 300)
  AND char_length(btrim(message)) BETWEEN 1 AND 5000
  AND (locale IS NULL OR locale IN ('ar','en'))
);