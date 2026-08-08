-- 1. Operational sub-roles alongside the general `staff` role.
ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'student_affairs';
ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'exam_board';
ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'finance_staff';
