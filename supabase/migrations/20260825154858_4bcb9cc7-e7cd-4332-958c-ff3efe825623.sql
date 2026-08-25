-- 1. New role value (cannot be referenced in this same migration; only used
--    inside plpgsql bodies, which are parsed at first execution).
ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'admin';

-- 2. Account lifecycle + staff department vocabularies.
CREATE TYPE public.account_status AS ENUM ('guest', 'approved', 'rejected');
CREATE TYPE public.staff_department AS ENUM ('student_affairs', 'examinations', 'registry', 'general');

ALTER TABLE public.profiles
  ADD COLUMN account_status    public.account_status NOT NULL DEFAULT 'guest',
  ADD COLUMN requested_role    public.app_role,
  ADD COLUMN department        public.staff_department,
  ADD COLUMN employee_id       text,
  ADD COLUMN job_title         text,
  ADD COLUMN status_reason     text,
  ADD COLUMN status_decided_at timestamptz,
  ADD COLUMN status_decided_by uuid;

-- Existing accounts are already provisioned: keep them working.
UPDATE public.profiles SET account_status = 'approved';

CREATE INDEX IF NOT EXISTS profiles_account_status_idx ON public.profiles (account_status);

-- 3. Internal helpers (private schema, never exposed to the Data API).
CREATE OR REPLACE FUNCTION private.account_status(_uid uuid)
RETURNS public.account_status
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, private
AS $$ SELECT account_status FROM public.profiles WHERE id = _uid $$;

CREATE OR REPLACE FUNCTION private.is_approved(_uid uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, private
AS $$ SELECT COALESCE((SELECT account_status = 'approved' FROM public.profiles WHERE id = _uid), false) $$;

CREATE OR REPLACE FUNCTION private.staff_department(_uid uuid)
RETURNS public.staff_department
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, private
AS $$ SELECT department FROM public.profiles WHERE id = _uid $$;

-- plpgsql so the new 'admin' enum label is resolved after this migration commits.
CREATE OR REPLACE FUNCTION private.is_account_admin(_uid uuid)
RETURNS boolean
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, private
AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _uid AND role IN ('admin', 'super_admin')
  );
END;
$$;

REVOKE ALL ON FUNCTION private.account_status(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION private.is_approved(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION private.staff_department(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION private.is_account_admin(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.account_status(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.is_approved(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.staff_department(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.is_account_admin(uuid) TO authenticated, service_role;

-- 4. Nobody may promote themselves: lock the new governance columns.
CREATE OR REPLACE FUNCTION public.protect_profile_identity_fields()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  privileged boolean;
  governor   boolean;
BEGIN
  IF current_setting('role', true) = 'service_role'
     OR auth.role() = 'service_role'
     OR current_setting('app.profile_change_approved', true) = 'on' THEN
    RETURN NEW;
  END IF;

  privileged :=
    private.has_role(auth.uid(), 'super_admin')
    OR private.has_role(auth.uid(), 'staff')
    OR private.has_role(auth.uid(), 'student_affairs');

  governor := private.is_account_admin(auth.uid());

  IF NOT privileged THEN
    NEW.full_name_ar := OLD.full_name_ar;
    NEW.full_name_en := OLD.full_name_en;
    NEW.email        := OLD.email;
    NEW.phone        := OLD.phone;
  END IF;

  -- Account governance columns are admin-only, whatever other roles apply.
  IF NOT governor THEN
    NEW.account_status    := OLD.account_status;
    NEW.requested_role    := OLD.requested_role;
    NEW.department        := OLD.department;
    NEW.employee_id       := OLD.employee_id;
    NEW.status_reason     := OLD.status_reason;
    NEW.status_decided_at := OLD.status_decided_at;
    NEW.status_decided_by := OLD.status_decided_by;
  END IF;

  RETURN NEW;
END;
$$;

-- 5. Admin read/decide access to the approval queue.
CREATE POLICY "Account admins read all profiles"
  ON public.profiles FOR SELECT TO authenticated
  USING (private.is_account_admin(auth.uid()));

CREATE POLICY "Account admins update accounts"
  ON public.profiles FOR UPDATE TO authenticated
  USING (private.is_account_admin(auth.uid()))
  WITH CHECK (private.is_account_admin(auth.uid()));

-- 6. A rejected applicant may ask for one more review (status back to guest).
CREATE OR REPLACE FUNCTION public.request_account_review(_note text DEFAULT NULL)
RETURNS public.account_status
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  current_state public.account_status;
BEGIN
  SELECT account_status INTO current_state FROM public.profiles WHERE id = auth.uid();
  IF current_state IS NULL THEN
    RAISE EXCEPTION 'no_profile';
  END IF;
  IF current_state <> 'rejected' THEN
    RETURN current_state;
  END IF;

  PERFORM set_config('app.profile_change_approved', 'on', true);
  UPDATE public.profiles
     SET account_status    = 'guest',
         status_reason     = NULLIF(btrim(COALESCE(_note, '')), ''),
         status_decided_at = NULL,
         status_decided_by = NULL,
         updated_at        = now()
   WHERE id = auth.uid();
  PERFORM set_config('app.profile_change_approved', 'off', true);

  RETURN 'guest';
END;
$$;

REVOKE ALL ON FUNCTION public.request_account_review(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.request_account_review(text) TO authenticated;

-- 7. Sign-up no longer grants a role: it records what was asked for and parks
--    the account as a guest until an admin decides.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  wanted text := lower(btrim(COALESCE(NEW.raw_user_meta_data->>'requested_role', 'student')));
  wanted_role public.app_role;
BEGIN
  IF wanted = 'instructor' THEN wanted := 'teacher'; END IF;
  IF wanted NOT IN ('student', 'teacher', 'trainer', 'staff') THEN
    wanted := 'student';
  END IF;
  wanted_role := wanted::public.app_role;

  INSERT INTO public.profiles (
    id, email, full_name_ar, full_name_en,
    account_status, requested_role, department, employee_id, job_title
  )
  VALUES (
    NEW.id, NEW.email,
    NEW.raw_user_meta_data->>'full_name_ar',
    COALESCE(NEW.raw_user_meta_data->>'full_name_en', NEW.raw_user_meta_data->>'full_name'),
    'guest',
    wanted_role,
    CASE WHEN wanted_role = 'staff'
      THEN NULLIF(btrim(COALESCE(NEW.raw_user_meta_data->>'department', '')), '')::public.staff_department
      ELSE NULL END,
    NULLIF(btrim(COALESCE(NEW.raw_user_meta_data->>'employee_id', '')), ''),
    NULLIF(btrim(COALESCE(NEW.raw_user_meta_data->>'job_title', '')), '')
  );

  RETURN NEW;
END;
$$;