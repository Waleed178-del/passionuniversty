DROP FUNCTION IF EXISTS public.match_kb_chunks(extensions.vector(1536), integer, double precision);

CREATE OR REPLACE FUNCTION private.match_kb_chunks(
  _query extensions.vector(1536),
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
SET search_path = public, extensions
AS $$
  SELECT c.id, c.document_id, c.ordinal, c.content, d.title, d.filename,
         (1 - (c.embedding <=> _query))::double precision AS similarity
  FROM public.kb_chunks c
  JOIN public.kb_documents d ON d.id = c.document_id
  WHERE d.status = 'indexed'
    AND (1 - (c.embedding <=> _query)) >= _min_similarity
  ORDER BY c.embedding <=> _query
  LIMIT GREATEST(_match_count, 1);
$$;

REVOKE ALL ON FUNCTION private.match_kb_chunks(extensions.vector(1536), integer, double precision) FROM PUBLIC;
REVOKE ALL ON FUNCTION private.match_kb_chunks(extensions.vector(1536), integer, double precision) FROM anon;
REVOKE ALL ON FUNCTION private.match_kb_chunks(extensions.vector(1536), integer, double precision) FROM authenticated;
GRANT EXECUTE ON FUNCTION private.match_kb_chunks(extensions.vector(1536), integer, double precision) TO service_role;

-- Retrieval is reached through a thin public wrapper so PostgREST can call it
-- with the service role only.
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
    (SELECT array_to_string(array_agg(v::text ORDER BY ord), ',')
       FROM jsonb_array_elements_text(_query) WITH ORDINALITY AS t(v, ord))
      ::extensions.vector(1536),
    _match_count, _min_similarity);
$$;
REVOKE ALL ON FUNCTION public.kb_search(jsonb, integer, double precision) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.kb_search(jsonb, integer, double precision) FROM anon;
REVOKE ALL ON FUNCTION public.kb_search(jsonb, integer, double precision) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.kb_search(jsonb, integer, double precision) TO service_role;