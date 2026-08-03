CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- Fuzzy / partial matching for global search
CREATE INDEX IF NOT EXISTS idx_students_number_trgm ON public.students USING gin (student_number gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_profiles_name_ar_trgm ON public.profiles USING gin (full_name_ar gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_profiles_name_en_trgm ON public.profiles USING gin (full_name_en gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_profiles_email_trgm ON public.profiles USING gin (email gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_courses_code_trgm ON public.courses USING gin (code gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_courses_title_ar_trgm ON public.courses USING gin (title_ar gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_courses_title_en_trgm ON public.courses USING gin (title_en gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_programs_name_ar_trgm ON public.programs USING gin (name_ar gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_programs_name_en_trgm ON public.programs USING gin (name_en gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_requests_title_trgm ON public.requests USING gin (title gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_exams_title_ar_trgm ON public.exams USING gin (title_ar gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_cms_pages_title_ar_trgm ON public.cms_pages USING gin (title_ar gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_cms_pages_title_en_trgm ON public.cms_pages USING gin (title_en gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_cms_pages_slug_trgm ON public.cms_pages USING gin (slug gin_trgm_ops);

-- Sort / filter columns used by the paginated lists
CREATE INDEX IF NOT EXISTS idx_students_student_number ON public.students (student_number);
CREATE INDEX IF NOT EXISTS idx_notifications_user_created ON public.notifications (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_log_created_at ON public.audit_log (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_requests_created_at ON public.requests (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_requests_requester_created ON public.requests (requester_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_courses_program_code ON public.courses (program_id, code);