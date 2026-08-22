REVOKE EXECUTE ON FUNCTION public.protect_media_asset_ownership() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.protect_media_asset_ownership() TO service_role;