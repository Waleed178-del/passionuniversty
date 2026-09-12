-- 1. alumni_outreach: graduate self-read of approved outreach records
CREATE POLICY "Graduates read own approved outreach"
ON public.alumni_outreach
FOR SELECT
TO authenticated
USING (
  status = 'approved'::public.alumni_outreach_status
  AND EXISTS (
    SELECT 1 FROM public.alumni a
    WHERE a.id = alumni_outreach.alumni_id AND a.user_id = auth.uid()
  )
);

-- 2. media bucket: require the parsed course id to reference a real course
CREATE OR REPLACE FUNCTION private.course_exists(_course_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT _course_id IS NOT NULL
     AND EXISTS (SELECT 1 FROM public.courses c WHERE c.id = _course_id)
$$;

DROP POLICY IF EXISTS "Content authors write media" ON storage.objects;
CREATE POLICY "Content authors write media"
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'media'
  AND (
    (
      (storage.foldername(name))[1] = 'cms'
      AND (private.has_role(auth.uid(), 'staff'::app_role) OR private.has_role(auth.uid(), 'super_admin'::app_role))
    )
    OR (
      (storage.foldername(name))[1] = 'course'
      AND private.course_exists(private.uuid_or_null((storage.foldername(name))[2]))
      AND (
        private.has_role(auth.uid(), 'staff'::app_role)
        OR private.has_role(auth.uid(), 'super_admin'::app_role)
        OR private.is_instructor_of_course(auth.uid(), private.uuid_or_null((storage.foldername(name))[2]))
      )
    )
  )
);

DROP POLICY IF EXISTS "Content authors update media" ON storage.objects;
CREATE POLICY "Content authors update media"
ON storage.objects
FOR UPDATE
TO authenticated
USING (
  bucket_id = 'media'
  AND (
    owner = auth.uid()
    OR (
      (storage.foldername(name))[1] = 'cms'
      AND (private.has_role(auth.uid(), 'staff'::app_role) OR private.has_role(auth.uid(), 'super_admin'::app_role))
    )
    OR (
      (storage.foldername(name))[1] = 'course'
      AND private.course_exists(private.uuid_or_null((storage.foldername(name))[2]))
      AND (
        private.has_role(auth.uid(), 'staff'::app_role)
        OR private.has_role(auth.uid(), 'super_admin'::app_role)
        OR private.is_instructor_of_course(auth.uid(), private.uuid_or_null((storage.foldername(name))[2]))
      )
    )
  )
)
WITH CHECK (
  bucket_id = 'media'
  AND (
    (
      (storage.foldername(name))[1] = 'cms'
      AND (private.has_role(auth.uid(), 'staff'::app_role) OR private.has_role(auth.uid(), 'super_admin'::app_role))
    )
    OR (
      (storage.foldername(name))[1] = 'course'
      AND private.course_exists(private.uuid_or_null((storage.foldername(name))[2]))
      AND (
        private.has_role(auth.uid(), 'staff'::app_role)
        OR private.has_role(auth.uid(), 'super_admin'::app_role)
        OR private.is_instructor_of_course(auth.uid(), private.uuid_or_null((storage.foldername(name))[2]))
      )
    )
  )
);

DROP POLICY IF EXISTS "Content authors delete media" ON storage.objects;
CREATE POLICY "Content authors delete media"
ON storage.objects
FOR DELETE
TO authenticated
USING (
  bucket_id = 'media'
  AND (
    owner = auth.uid()
    OR (
      (storage.foldername(name))[1] = 'cms'
      AND (private.has_role(auth.uid(), 'staff'::app_role) OR private.has_role(auth.uid(), 'super_admin'::app_role))
    )
    OR (
      (storage.foldername(name))[1] = 'course'
      AND private.course_exists(private.uuid_or_null((storage.foldername(name))[2]))
      AND (
        private.has_role(auth.uid(), 'staff'::app_role)
        OR private.has_role(auth.uid(), 'super_admin'::app_role)
        OR private.is_instructor_of_course(auth.uid(), private.uuid_or_null((storage.foldername(name))[2]))
      )
    )
  )
);

-- 3. workflow configuration: data-driven scoping instead of a broad role list
CREATE OR REPLACE FUNCTION private.is_request_workflow_participant(_uid uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles ur
    WHERE ur.user_id = _uid
      AND (
        ur.role IN ('super_admin'::app_role, 'staff'::app_role)
        OR EXISTS (
          SELECT 1 FROM public.request_stage_definitions d
          WHERE d.approver_role = ur.role
        )
        OR EXISTS (
          SELECT 1 FROM public.request_transitions t
          WHERE ur.role::text = ANY (t.allowed_roles)
        )
      )
  )
$$;

DROP POLICY IF EXISTS "Staff can view stage definitions" ON public.request_stage_definitions;
CREATE POLICY "Workflow participants view stage definitions"
ON public.request_stage_definitions
FOR SELECT
TO authenticated
USING (private.is_request_workflow_participant(auth.uid()));

DROP POLICY IF EXISTS "request_transitions staff read" ON public.request_transitions;
CREATE POLICY "Workflow participants read transitions"
ON public.request_transitions
FOR SELECT
TO authenticated
USING (private.is_request_workflow_participant(auth.uid()));