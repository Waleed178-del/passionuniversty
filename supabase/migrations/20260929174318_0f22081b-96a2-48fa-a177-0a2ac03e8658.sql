ALTER TABLE public.cms_pages
  ADD COLUMN featured_media_id uuid NULL REFERENCES public.media_assets(id) ON DELETE SET NULL;

CREATE INDEX cms_pages_featured_media_id_idx
  ON public.cms_pages(featured_media_id)
  WHERE featured_media_id IS NOT NULL;

CREATE OR REPLACE FUNCTION private.is_published_media_reference(_asset_id uuid, _bucket_path text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, private, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.cms_pages p
    WHERE p.is_published
      AND (
        p.featured_media_id = _asset_id
        OR p.blocks @> jsonb_build_object(
          'blocks', jsonb_build_array(jsonb_build_object('media_id', _asset_id))
        )
        OR p.blocks::text LIKE '%' || _asset_id::text || '%'
      )
  );
$$;

REVOKE ALL ON FUNCTION private.is_published_media_reference(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.is_published_media_reference(uuid, text) TO anon, authenticated, service_role;