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
    SELECT DISTINCT media_id
    FROM (
      SELECT b ->> 'media_id' AS media_id
      FROM jsonb_array_elements(NEW.blocks -> 'blocks') AS b
      WHERE b ? 'media_id' AND nullif(b ->> 'media_id', '') IS NOT NULL
      UNION ALL
      SELECT child ->> 'media_id'
      FROM jsonb_array_elements(NEW.blocks -> 'blocks') AS b
      CROSS JOIN LATERAL jsonb_array_elements(
        CASE
          WHEN b ->> 'type' = 'hero_carousel' THEN coalesce(b -> 'slides', '[]'::jsonb)
          WHEN b ->> 'type' = 'study_tracks' THEN coalesce(b -> 'tracks', '[]'::jsonb)
          ELSE '[]'::jsonb
        END
      ) AS child
      WHERE nullif(child ->> 'media_id', '') IS NOT NULL
    ) refs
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