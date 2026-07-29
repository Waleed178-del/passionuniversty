-- ============ student_documents ============
CREATE TABLE public.student_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  uploaded_by uuid,
  kind text NOT NULL DEFAULT 'other',
  title text NOT NULL,
  file_path text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.student_documents TO authenticated;
GRANT ALL ON public.student_documents TO service_role;
ALTER TABLE public.student_documents ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Students read own documents" ON public.student_documents
FOR SELECT TO authenticated
USING (EXISTS (SELECT 1 FROM public.students s WHERE s.id = student_id AND s.user_id = auth.uid()));

CREATE POLICY "Students upload own documents" ON public.student_documents
FOR INSERT TO authenticated
WITH CHECK (EXISTS (SELECT 1 FROM public.students s WHERE s.id = student_id AND s.user_id = auth.uid()));

CREATE POLICY "Students delete own documents" ON public.student_documents
FOR DELETE TO authenticated
USING (EXISTS (SELECT 1 FROM public.students s WHERE s.id = student_id AND s.user_id = auth.uid()));

CREATE POLICY "Staff manage all documents" ON public.student_documents
FOR ALL TO authenticated
USING (private.has_role(auth.uid(), 'staff') OR private.has_role(auth.uid(), 'super_admin'))
WITH CHECK (private.has_role(auth.uid(), 'staff') OR private.has_role(auth.uid(), 'super_admin'));

CREATE TRIGGER student_documents_updated_at BEFORE UPDATE ON public.student_documents
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE INDEX idx_student_documents_student ON public.student_documents(student_id);

-- ============ request_payments ============
CREATE TABLE public.request_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id uuid NOT NULL REFERENCES public.requests(id) ON DELETE CASCADE,
  amount numeric NOT NULL DEFAULT 0,
  currency text NOT NULL DEFAULT 'USD',
  status text NOT NULL DEFAULT 'pending',
  reference text,
  paid_at timestamptz,
  confirmed_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.request_payments TO authenticated;
GRANT ALL ON public.request_payments TO service_role;
ALTER TABLE public.request_payments ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Requester reads own payment" ON public.request_payments
FOR SELECT TO authenticated
USING (EXISTS (SELECT 1 FROM public.requests r WHERE r.id = request_id AND r.requester_id = auth.uid()));

CREATE POLICY "Requester creates own payment" ON public.request_payments
FOR INSERT TO authenticated
WITH CHECK (EXISTS (SELECT 1 FROM public.requests r WHERE r.id = request_id AND r.requester_id = auth.uid()));

CREATE POLICY "Staff manage payments" ON public.request_payments
FOR ALL TO authenticated
USING (private.has_role(auth.uid(), 'staff') OR private.has_role(auth.uid(), 'super_admin'))
WITH CHECK (private.has_role(auth.uid(), 'staff') OR private.has_role(auth.uid(), 'super_admin'));

CREATE TRIGGER request_payments_updated_at BEFORE UPDATE ON public.request_payments
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE UNIQUE INDEX idx_request_payments_request ON public.request_payments(request_id);

-- ============ storage policies ============
CREATE POLICY "Signed-in users read media" ON storage.objects
FOR SELECT TO authenticated USING (bucket_id = 'media');

CREATE POLICY "Content authors write media" ON storage.objects
FOR INSERT TO authenticated WITH CHECK (
  bucket_id = 'media' AND (
    private.has_role(auth.uid(), 'teacher') OR
    private.has_role(auth.uid(), 'staff') OR
    private.has_role(auth.uid(), 'super_admin')
  )
);

CREATE POLICY "Content authors update media" ON storage.objects
FOR UPDATE TO authenticated USING (
  bucket_id = 'media' AND (
    private.has_role(auth.uid(), 'staff') OR
    private.has_role(auth.uid(), 'super_admin') OR
    owner = auth.uid()
  )
);

CREATE POLICY "Content authors delete media" ON storage.objects
FOR DELETE TO authenticated USING (
  bucket_id = 'media' AND (
    private.has_role(auth.uid(), 'staff') OR
    private.has_role(auth.uid(), 'super_admin') OR
    owner = auth.uid()
  )
);

CREATE POLICY "Users read own private docs" ON storage.objects
FOR SELECT TO authenticated USING (
  bucket_id = 'private-docs' AND (
    (storage.foldername(name))[1] = auth.uid()::text OR
    private.has_role(auth.uid(), 'staff') OR
    private.has_role(auth.uid(), 'super_admin') OR
    private.has_role(auth.uid(), 'teacher')
  )
);

CREATE POLICY "Users upload own private docs" ON storage.objects
FOR INSERT TO authenticated WITH CHECK (
  bucket_id = 'private-docs' AND (storage.foldername(name))[1] = auth.uid()::text
);

CREATE POLICY "Users delete own private docs" ON storage.objects
FOR DELETE TO authenticated USING (
  bucket_id = 'private-docs' AND (
    (storage.foldername(name))[1] = auth.uid()::text OR
    private.has_role(auth.uid(), 'super_admin')
  )
);