CREATE EXTENSION IF NOT EXISTS vector WITH SCHEMA extensions;

-- Which roles may curate the corpus that grounds assistant answers.
CREATE OR REPLACE FUNCTION private.is_kb_manager(_uid uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, private
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _uid
      AND role IN ('super_admin', 'staff', 'teacher', 'trainer')
  );
$$;
REVOKE ALL ON FUNCTION private.is_kb_manager(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.is_kb_manager(uuid) TO authenticated, service_role;

CREATE TABLE public.kb_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  filename text NOT NULL,
  source_kind text NOT NULL DEFAULT 'text' CHECK (source_kind IN ('text', 'file')),
  storage_path text,
  content_type text,
  byte_size integer,
  tags text[] NOT NULL DEFAULT '{}',
  status text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'processing', 'indexed', 'failed')),
  error text,
  chunk_count integer NOT NULL DEFAULT 0,
  char_count integer NOT NULL DEFAULT 0,
  raw_text text,
  created_by uuid REFERENCES auth.users ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.kb_documents TO authenticated;
GRANT ALL ON public.kb_documents TO service_role;
ALTER TABLE public.kb_documents ENABLE ROW LEVEL SECURITY;
CREATE POLICY "KB managers read documents" ON public.kb_documents
  FOR SELECT TO authenticated USING (private.is_kb_manager(auth.uid()));
CREATE POLICY "KB managers write documents" ON public.kb_documents
  FOR ALL TO authenticated
  USING (private.is_kb_manager(auth.uid()))
  WITH CHECK (private.is_kb_manager(auth.uid()));
CREATE TRIGGER kb_documents_set_updated_at BEFORE UPDATE ON public.kb_documents
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Chunks and their embeddings are never exposed to the Data API: retrieval runs
-- server-side so a client can never dump the corpus or the vectors.
CREATE TABLE public.kb_chunks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id uuid NOT NULL REFERENCES public.kb_documents(id) ON DELETE CASCADE,
  ordinal integer NOT NULL,
  content text NOT NULL,
  embedding extensions.vector(1536) NOT NULL,
  char_count integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (document_id, ordinal)
);
GRANT ALL ON public.kb_chunks TO service_role;
ALTER TABLE public.kb_chunks ENABLE ROW LEVEL SECURITY;
CREATE INDEX kb_chunks_embedding_idx ON public.kb_chunks
  USING hnsw (embedding extensions.vector_cosine_ops);
CREATE INDEX kb_chunks_document_idx ON public.kb_chunks (document_id);

CREATE OR REPLACE FUNCTION public.match_kb_chunks(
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
REVOKE ALL ON FUNCTION public.match_kb_chunks(extensions.vector, integer, double precision) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.match_kb_chunks(extensions.vector, integer, double precision) TO service_role;

CREATE TABLE public.ai_conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users ON DELETE CASCADE,
  title text NOT NULL DEFAULT 'New conversation',
  locale text NOT NULL DEFAULT 'en',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.ai_conversations TO authenticated;
GRANT ALL ON public.ai_conversations TO service_role;
ALTER TABLE public.ai_conversations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Own conversations" ON public.ai_conversations
  FOR ALL TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());
CREATE TRIGGER ai_conversations_set_updated_at BEFORE UPDATE ON public.ai_conversations
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE INDEX ai_conversations_user_idx ON public.ai_conversations (user_id, updated_at DESC);

CREATE TABLE public.ai_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid NOT NULL REFERENCES public.ai_conversations(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('user', 'assistant')),
  content text NOT NULL,
  sources jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.ai_messages TO authenticated;
GRANT ALL ON public.ai_messages TO service_role;
ALTER TABLE public.ai_messages ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Own conversation messages" ON public.ai_messages
  FOR SELECT TO authenticated USING (
    EXISTS (SELECT 1 FROM public.ai_conversations c
            WHERE c.id = conversation_id AND c.user_id = auth.uid())
  );
CREATE INDEX ai_messages_conversation_idx ON public.ai_messages (conversation_id, created_at);