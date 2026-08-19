-- Admissions: applicants may only respond to a real decision, and never re-point the row.
CREATE OR REPLACE FUNCTION public.protect_admission_decision_fields()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  IF current_setting('role', true) = 'service_role' OR auth.role() = 'service_role' THEN
    RETURN NEW;
  END IF;

  IF private.has_role(auth.uid(), 'staff')
     OR private.has_role(auth.uid(), 'super_admin')
     OR private.is_registry_officer(auth.uid()) THEN
    RETURN NEW;
  END IF;

  -- Ownership of the application is immutable for self-service updates.
  NEW.student_id      := OLD.student_id;
  NEW.status          := OLD.status;
  NEW.decision        := OLD.decision;
  NEW.decision_date   := OLD.decision_date;
  NEW.decision_reason := OLD.decision_reason;
  NEW.conditions      := OLD.conditions;

  -- An offer response is only meaningful once a decision exists, and is answered once.
  IF NEW.offer_response IS DISTINCT FROM OLD.offer_response THEN
    IF OLD.decision IS NULL OR OLD.offer_response IS NOT NULL OR NEW.offer_response IS NULL THEN
      NEW.offer_response := OLD.offer_response;
      NEW.offer_responded_at := OLD.offer_responded_at;
    ELSE
      NEW.offer_responded_at := now();
    END IF;
  ELSE
    NEW.offer_responded_at := OLD.offer_responded_at;
  END IF;

  RETURN NEW;
END;
$function$;

-- Interview slots: applicants may only claim a free slot for themselves.
CREATE OR REPLACE FUNCTION public.protect_interview_slot_fields()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  _caller_student uuid;
BEGIN
  IF current_setting('role', true) = 'service_role' OR auth.role() = 'service_role' THEN
    RETURN NEW;
  END IF;

  IF private.is_registrar(auth.uid()) OR OLD.interviewer_id = auth.uid() THEN
    RETURN NEW;
  END IF;

  -- Scheduling attributes are staff-owned and never change on a booking update.
  NEW.interviewer_id   := OLD.interviewer_id;
  NEW.starts_at        := OLD.starts_at;
  NEW.ends_at          := OLD.ends_at;
  NEW.mode             := OLD.mode;
  NEW.location_or_url  := OLD.location_or_url;

  SELECT s.id INTO _caller_student
  FROM public.students s
  WHERE s.user_id = auth.uid()
  LIMIT 1;

  -- The only self-service transition allowed: free slot -> booked by the caller.
  IF NEW.booked_by_student_id IS DISTINCT FROM OLD.booked_by_student_id THEN
    IF OLD.booked_by_student_id IS NOT NULL
       OR OLD.is_available IS NOT TRUE
       OR _caller_student IS NULL
       OR NEW.booked_by_student_id IS DISTINCT FROM _caller_student THEN
      NEW.booked_by_student_id := OLD.booked_by_student_id;
      NEW.is_available := OLD.is_available;
      RETURN NEW;
    END IF;
    NEW.is_available := false;
  ELSE
    NEW.is_available := OLD.is_available;
  END IF;

  RETURN NEW;
END;
$function$;

-- Students: the normalised national ID is always derived, never supplied.
CREATE OR REPLACE FUNCTION public.protect_student_sensitive_fields()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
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

  NEW.national_id_normalized := OLD.national_id_normalized;

  RETURN NEW;
END;
$function$;