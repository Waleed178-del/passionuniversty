REVOKE ALL ON FUNCTION public.protect_student_sensitive_fields() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.protect_admission_decision_fields() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.protect_interview_slot_fields() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.protect_payment_attempt_fields() FROM PUBLIC, anon, authenticated;