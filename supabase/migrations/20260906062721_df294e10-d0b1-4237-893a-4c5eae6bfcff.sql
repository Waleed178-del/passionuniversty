INSERT INTO public.request_stage_definitions
  (request_type, stage_key, position, label_ar, label_en, approver_role, requires_upload, sla_days, is_terminal)
VALUES
  ('leave', 'dept_review', 1, 'مراجعة رئيس القسم', 'Department head review', 'department_head', false, 3, false),
  ('leave', 'registry_record', 2, 'تسجيل في السجلات', 'Recorded by registry', 'registrar', false, 5, true)
ON CONFLICT DO NOTHING;