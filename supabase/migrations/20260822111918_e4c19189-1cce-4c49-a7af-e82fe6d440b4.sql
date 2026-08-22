CREATE OR REPLACE FUNCTION public.kb_search(
  _query jsonb,
  _match_count integer DEFAULT 6,
  _min_similarity double precision DEFAULT 0.35
)
RETURNS TABLE (
  chunk_id uuid,
  document_id uuid,
  ordinal integer,
  content text,
  title text,
  filename text,
  similarity double precision
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, private, extensions
AS $$
  SELECT * FROM private.match_kb_chunks(
    ('[' || (
      SELECT string_agg(v, ',' ORDER BY ord)
        FROM jsonb_array_elements_text(_query) WITH ORDINALITY AS t(v, ord)
    ) || ']')::extensions.vector(1536),
    _match_count, _min_similarity);
$$;
REVOKE ALL ON FUNCTION public.kb_search(jsonb, integer, double precision) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.kb_search(jsonb, integer, double precision) FROM anon;
REVOKE ALL ON FUNCTION public.kb_search(jsonb, integer, double precision) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.kb_search(jsonb, integer, double precision) TO service_role;