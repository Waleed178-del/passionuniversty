-- ============================================================================
-- 1) Interview slot booking race: hard DB guarantees against double-booking
-- ============================================================================

-- One interview per slot, forever.
CREATE UNIQUE INDEX IF NOT EXISTS interviews_one_booking_per_slot
  ON public.interviews (slot_id)
  WHERE slot_id IS NOT NULL;

-- A booked slot can never simultaneously be flagged available.
ALTER TABLE public.interview_slots
  ADD CONSTRAINT interview_slots_booked_means_unavailable
  CHECK (booked_by_student_id IS NULL OR is_available = false);

-- The trigger runs under the row lock taken by the UPDATE, so OLD reflects the
-- post-lock state. Reject invalid booking transitions explicitly instead of
-- silently reverting them, so a race loser gets a hard error.
CREATE OR REPLACE FUNCTION public.protect_interview_slot_fields()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $func$
DECLARE
  _caller_student uuid;
BEGIN
  IF current_setting('role', true) = 'service_role' OR auth.role() = 'service_role' THEN
    RETURN NEW;
  END IF;

  IF private.is_registrar(auth.uid()) OR OLD.interviewer_id = auth.uid() THEN
    RETURN NEW;
  END IF;

  -- Scheduling attributes are staff-owned and never change on a booking update.
  NEW.interviewer_id   := OLD.interviewer_id;
  NEW.starts_at        := OLD.starts_at;
  NEW.ends_at          := OLD.ends_at;
  NEW.mode             := OLD.mode;
  NEW.location_or_url  := OLD.location_or_url;

  SELECT s.id INTO _caller_student
  FROM public.students s
  WHERE s.user_id = auth.uid()
  LIMIT 1;

  -- The only self-service transition allowed: free slot -> booked by the caller.
  IF NEW.booked_by_student_id IS DISTINCT FROM OLD.booked_by_student_id THEN
    IF OLD.booked_by_student_id IS NOT NULL THEN
      RAISE EXCEPTION 'SLOT_ALREADY_BOOKED: %', OLD.id;
    END IF;
    IF OLD.is_available IS NOT TRUE THEN
      RAISE EXCEPTION 'SLOT_NOT_AVAILABLE: %', OLD.id;
    END IF;
    IF _caller_student IS NULL OR NEW.booked_by_student_id IS DISTINCT FROM _caller_student THEN
      RAISE EXCEPTION 'SLOT_BOOKING_NOT_OWNER: %', OLD.id;
    END IF;
    NEW.is_available := false;
  ELSE
    NEW.is_available := OLD.is_available;
  END IF;

  RETURN NEW;
END;
$func$;

-- ============================================================================
-- 2) Anon media visibility: require a verified published-CMS reference,
--    not just the 'cms/' path prefix
-- ============================================================================

-- True when the asset is referenced by at least one published CMS page,
-- either as a block media_id or as the page's featured image.
CREATE OR REPLACE FUNCTION private.is_published_media_reference(_asset_id uuid, _bucket_path text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $func$
  SELECT EXISTS (
    SELECT 1
    FROM public.cms_pages p
    WHERE p.is_published
      AND (
        EXISTS (
          SELECT 1
          FROM jsonb_array_elements(coalesce(p.blocks -> 'blocks', '[]'::jsonb)) AS b
          WHERE b ->> 'media_id' = _asset_id::text
        )
        OR (
          p.featured_image_url IS NOT NULL
          AND _bucket_path IS NOT NULL
          AND length(_bucket_path) > 0
          AND right(p.featured_image_url, length(_bucket_path)) = _bucket_path
        )
      )
  );
$func$;

REVOKE ALL ON FUNCTION private.is_published_media_reference(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.is_published_media_reference(uuid, text) TO anon, authenticated;
GRANT USAGE ON SCHEMA private TO anon;

-- Metadata rows: anon only sees assets referenced by a published page.
DROP POLICY IF EXISTS "Anon reads cms media assets" ON public.media_assets;
CREATE POLICY "Anon reads published cms media assets"
ON public.media_assets
FOR SELECT
TO anon
USING (
  bucket_path LIKE 'cms/%'
  AND private.is_published_media_reference(id, bucket_path)
);

-- Storage objects: anon signed URLs only for published-referenced cms objects.
DROP POLICY IF EXISTS "Public read cms media objects" ON storage.objects;
CREATE POLICY "Public read published cms media objects"
ON storage.objects
FOR SELECT
TO anon
USING (
  bucket_id = 'media'
  AND (storage.foldername(name))[1] = 'cms'
  AND EXISTS (
    SELECT 1
    FROM public.media_assets m
    WHERE (m.bucket_path = name OR m.bucket_path = 'media::' || name)
      AND private.is_published_media_reference(m.id, m.bucket_path)
  )
);

-- ============================================================================
-- 3) Media ownership integrity: uploaded_by always comes from the verified
--    session and is immutable afterwards
-- ============================================================================

CREATE OR REPLACE FUNCTION public.protect_media_asset_ownership()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $func$
BEGIN
  IF current_setting('role', true) = 'service_role' OR auth.role() = 'service_role' THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    -- Ownership is stamped from the verified session, never from the payload.
    NEW.uploaded_by := auth.uid();
    RETURN NEW;
  END IF;

  -- UPDATE: ownership can never be reassigned.
  NEW.uploaded_by := OLD.uploaded_by;
  RETURN NEW;
END;
$func$;

DROP TRIGGER IF EXISTS protect_media_asset_ownership ON public.media_assets;
CREATE TRIGGER protect_media_asset_ownership
  BEFORE INSERT OR UPDATE ON public.media_assets
  FOR EACH ROW EXECUTE FUNCTION public.protect_media_asset_ownership();