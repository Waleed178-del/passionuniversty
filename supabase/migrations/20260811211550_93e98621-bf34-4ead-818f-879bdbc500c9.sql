-- 1. Teacher scoping helper -------------------------------------------------
CREATE OR REPLACE FUNCTION private.teaches_student(_uid uuid, _student_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.enrollments e
    WHERE e.student_id = _student_id
      AND (
        EXISTS (
          SELECT 1 FROM public.course_instructors ci
          WHERE ci.course_id = e.course_id AND ci.teacher_id = _uid
        )
        OR EXISTS (
          SELECT 1
          FROM public.instructor_assignments ia
          JOIN public.course_offerings co ON co.id = ia.offering_id
          WHERE co.course_id = e.course_id AND ia.instructor_id = _uid
        )
      )
  );
$$;

REVOKE ALL ON FUNCTION private.teaches_student(uuid, uuid) FROM PUBLIC;

DROP POLICY IF EXISTS "Staff read all students" ON public.students;
CREATE POLICY "Staff read all students"
ON public.students FOR SELECT TO authenticated
USING (
  private.has_role(auth.uid(), 'staff')
  OR private.has_role(auth.uid(), 'super_admin')
  OR private.is_registry_officer(auth.uid())
  OR (
    (private.has_role(auth.uid(), 'teacher') OR private.has_role(auth.uid(), 'trainer'))
    AND private.teaches_student(auth.uid(), id)
  )
);

-- 2. students: lock sensitive columns against self-edit ----------------------
CREATE OR REPLACE FUNCTION public.protect_student_sensitive_fields()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF current_setting('role', true) = 'service_role' OR auth.role() = 'service_role' THEN
    RETURN NEW;
  END IF;

  IF private.has_role(auth.uid(), 'staff')
     OR private.has_role(auth.uid(), 'super_admin')
     OR private.is_registry_officer(auth.uid()) THEN
    RETURN NEW;
  END IF;

  NEW.user_id          := OLD.user_id;
  NEW.student_number   := OLD.student_number;
  NEW.program_id       := OLD.program_id;
  NEW.admission_status := OLD.admission_status;
  NEW.national_id      := OLD.national_id;
  NEW.enrolled_at      := OLD.enrolled_at;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS students_protect_sensitive_fields ON public.students;
CREATE TRIGGER students_protect_sensitive_fields
BEFORE UPDATE ON public.students
FOR EACH ROW EXECUTE FUNCTION public.protect_student_sensitive_fields();

-- 3. admissions: lock decision columns --------------------------------------
CREATE OR REPLACE FUNCTION public.protect_admission_decision_fields()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF current_setting('role', true) = 'service_role' OR auth.role() = 'service_role' THEN
    RETURN NEW;
  END IF;

  IF private.has_role(auth.uid(), 'staff')
     OR private.has_role(auth.uid(), 'super_admin')
     OR private.is_registry_officer(auth.uid()) THEN
    RETURN NEW;
  END IF;

  NEW.status          := OLD.status;
  NEW.decision        := OLD.decision;
  NEW.decision_date   := OLD.decision_date;
  NEW.decision_reason := OLD.decision_reason;
  NEW.conditions      := OLD.conditions;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS admissions_protect_decision_fields ON public.admissions;
CREATE TRIGGER admissions_protect_decision_fields
BEFORE UPDATE ON public.admissions
FOR EACH ROW EXECUTE FUNCTION public.protect_admission_decision_fields();

-- 4. interview_slots: only booking columns are applicant-writable -----------
CREATE OR REPLACE FUNCTION public.protect_interview_slot_fields()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF current_setting('role', true) = 'service_role' OR auth.role() = 'service_role' THEN
    RETURN NEW;
  END IF;

  IF private.is_registrar(auth.uid()) OR OLD.interviewer_id = auth.uid() THEN
    RETURN NEW;
  END IF;

  NEW.interviewer_id   := OLD.interviewer_id;
  NEW.starts_at        := OLD.starts_at;
  NEW.ends_at          := OLD.ends_at;
  NEW.mode             := OLD.mode;
  NEW.location_or_url  := OLD.location_or_url;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS interview_slots_protect_fields ON public.interview_slots;
CREATE TRIGGER interview_slots_protect_fields
BEFORE UPDATE ON public.interview_slots
FOR EACH ROW EXECUTE FUNCTION public.protect_interview_slot_fields();

-- 5. payment_attempts: owners may only cancel a pending attempt -------------
DROP POLICY IF EXISTS "Owners cancel own pending attempts" ON public.payment_attempts;
CREATE POLICY "Owners cancel own pending attempts"
ON public.payment_attempts FOR UPDATE TO authenticated
USING (
  private.is_registry_officer(auth.uid())
  OR private.has_role(auth.uid(), 'finance_staff')
  OR (
    private.owns_student_row(auth.uid(), student_id)
    AND status = 'pending'::public.payment_attempt_status
  )
)
WITH CHECK (
  private.is_registry_officer(auth.uid())
  OR private.has_role(auth.uid(), 'finance_staff')
  OR (
    private.owns_student_row(auth.uid(), student_id)
    AND status = 'cancelled'::public.payment_attempt_status
  )
);

CREATE OR REPLACE FUNCTION public.protect_payment_attempt_fields()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF current_setting('role', true) = 'service_role' OR auth.role() = 'service_role' THEN
    RETURN NEW;
  END IF;

  IF private.is_registry_officer(auth.uid())
     OR private.has_role(auth.uid(), 'finance_staff') THEN
    RETURN NEW;
  END IF;

  -- Owner path: status is the only writable column, and only to 'cancelled'.
  NEW.invoice_id        := OLD.invoice_id;
  NEW.student_id        := OLD.student_id;
  NEW.provider_code     := OLD.provider_code;
  NEW.idempotency_key   := OLD.idempotency_key;
  NEW.provider_ref      := OLD.provider_ref;
  NEW.checkout_url      := OLD.checkout_url;
  NEW.amount            := OLD.amount;
  NEW.currency          := OLD.currency;
  NEW.failure_reason    := OLD.failure_reason;
  NEW.payment_record_id := OLD.payment_record_id;
  NEW.provider_payload  := OLD.provider_payload;
  NEW.expires_at        := OLD.expires_at;
  NEW.settled_at        := OLD.settled_at;
  NEW.created_by        := OLD.created_by;

  IF NEW.status IS DISTINCT FROM OLD.status
     AND NOT (OLD.status = 'pending'::public.payment_attempt_status
              AND NEW.status = 'cancelled'::public.payment_attempt_status) THEN
    RAISE EXCEPTION 'ILLEGAL_TRANSITION: % -> %', OLD.status, NEW.status;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS payment_attempts_protect_fields ON public.payment_attempts;
CREATE TRIGGER payment_attempts_protect_fields
BEFORE UPDATE ON public.payment_attempts
FOR EACH ROW EXECUTE FUNCTION public.protect_payment_attempt_fields();