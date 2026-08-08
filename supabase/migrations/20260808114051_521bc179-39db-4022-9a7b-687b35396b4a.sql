-- 1. Relational media library ------------------------------------------------
CREATE TABLE IF NOT EXISTS public.media_assets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  bucket_path text NOT NULL UNIQUE,
  mime_type text,
  bytes bigint,
  width int,
  height int,
  alt_ar text NOT NULL,
  alt_en text NOT NULL,
  caption_ar text,
  caption_en text,
  uploaded_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT media_assets_alt_ar_not_blank CHECK (btrim(alt_ar) <> ''),
  CONSTRAINT media_assets_alt_en_not_blank CHECK (btrim(alt_en) <> '')
);

GRANT SELECT ON public.media_assets TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.media_assets TO authenticated;
GRANT ALL ON public.media_assets TO service_role;

ALTER TABLE public.media_assets ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Anyone can read media assets" ON public.media_assets;
CREATE POLICY "Anyone can read media assets"
  ON public.media_assets FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "Editors manage media assets" ON public.media_assets;
CREATE POLICY "Editors manage media assets"
  ON public.media_assets FOR ALL TO authenticated
  USING (private.has_role(auth.uid(), 'super_admin') OR private.has_role(auth.uid(), 'staff'))
  WITH CHECK (private.has_role(auth.uid(), 'super_admin') OR private.has_role(auth.uid(), 'staff'));

DROP TRIGGER IF EXISTS media_assets_set_updated_at ON public.media_assets;
CREATE TRIGGER media_assets_set_updated_at BEFORE UPDATE ON public.media_assets
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 2. Versioned block document on cms_pages ------------------------------------
ALTER TABLE public.cms_pages
  ADD COLUMN IF NOT EXISTS blocks jsonb NOT NULL DEFAULT '{"version":"1.0.0","blocks":[]}'::jsonb;

-- Structural guard: the document must be the versioned envelope shape.
ALTER TABLE public.cms_pages DROP CONSTRAINT IF EXISTS cms_pages_blocks_envelope;
ALTER TABLE public.cms_pages ADD CONSTRAINT cms_pages_blocks_envelope CHECK (
  jsonb_typeof(blocks) = 'object'
  AND blocks ? 'version'
  AND blocks ? 'blocks'
  AND jsonb_typeof(blocks -> 'blocks') = 'array'
);

-- 3. Referential integrity for media_id references inside the JSONB document.
CREATE OR REPLACE FUNCTION public.validate_cms_blocks_media()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $$
DECLARE
  ref record;
  asset public.media_assets;
BEGIN
  FOR ref IN
    SELECT (b ->> 'media_id') AS media_id
    FROM jsonb_array_elements(NEW.blocks -> 'blocks') AS b
    WHERE b ? 'media_id' AND b ->> 'media_id' IS NOT NULL
  LOOP
    SELECT * INTO asset FROM public.media_assets WHERE id = ref.media_id::uuid;
    IF asset.id IS NULL THEN
      RAISE EXCEPTION 'MEDIA_ASSET_NOT_FOUND: %', ref.media_id;
    END IF;
    IF btrim(coalesce(asset.alt_ar, '')) = '' OR btrim(coalesce(asset.alt_en, '')) = '' THEN
      RAISE EXCEPTION 'MEDIA_ASSET_MISSING_ALT: %', ref.media_id;
    END IF;
  END LOOP;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS cms_pages_validate_blocks_media ON public.cms_pages;
CREATE TRIGGER cms_pages_validate_blocks_media
  BEFORE INSERT OR UPDATE OF blocks ON public.cms_pages
  FOR EACH ROW EXECUTE FUNCTION public.validate_cms_blocks_media();

-- 4. Public read access to CMS media objects in storage (signed URLs).
DROP POLICY IF EXISTS "Public read cms media objects" ON storage.objects;
CREATE POLICY "Public read cms media objects"
  ON storage.objects FOR SELECT TO anon, authenticated
  USING (bucket_id = 'media' AND (storage.foldername(name))[1] = 'cms');
