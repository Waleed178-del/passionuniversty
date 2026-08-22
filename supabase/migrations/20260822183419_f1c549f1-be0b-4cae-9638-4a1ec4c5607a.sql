ALTER TABLE public.fee_export_log DROP CONSTRAINT fee_export_log_action_check;
ALTER TABLE public.fee_export_log ADD CONSTRAINT fee_export_log_action_check
  CHECK (action = ANY (ARRAY['pdf_download','zip_download','csv_export','email','import']));

ALTER TABLE public.fee_export_log DROP CONSTRAINT fee_export_log_scope_check;
ALTER TABLE public.fee_export_log ADD CONSTRAINT fee_export_log_scope_check
  CHECK (scope = ANY (ARRAY['invoice','receipt','mixed','fees','roster','gradebook','students','courses','enrollments']));