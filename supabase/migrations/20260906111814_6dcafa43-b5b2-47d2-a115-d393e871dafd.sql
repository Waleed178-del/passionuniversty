-- 1. Course → required competencies
CREATE TABLE public.course_competencies (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  course_id uuid NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  competency public.competency_code NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (course_id, competency)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.course_competencies TO authenticated;
GRANT ALL ON public.course_competencies TO service_role;
ALTER TABLE public.course_competencies ENABLE ROW LEVEL SECURITY;

-- 2. Person → held competencies
CREATE TABLE public.instructor_competencies (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  competency public.competency_code NOT NULL,
  verified_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  verified_at timestamptz,
  note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, competency)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.instructor_competencies TO authenticated;
GRANT ALL ON public.instructor_competencies TO service_role;
ALTER TABLE public.instructor_competencies ENABLE ROW LEVEL SECURITY;

CREATE INDEX instructor_competencies_competency_idx
  ON public.instructor_competencies (competency);

CREATE TRIGGER course_competencies_touch
  BEFORE UPDATE ON public.course_competencies
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER instructor_competencies_touch
  BEFORE UPDATE ON public.instructor_competencies
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Who may curate the qualification registers.
CREATE OR REPLACE FUNCTION private.is_competency_curator(_uid uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles ur
    WHERE ur.user_id = _uid
      AND ur.role IN ('super_admin', 'admin', 'registrar', 'department_head', 'dean')
  )
$$;
REVOKE ALL ON FUNCTION private.is_competency_curator(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION private.is_competency_curator(uuid) TO authenticated, service_role;

CREATE POLICY "Signed-in users read course competencies"
  ON public.course_competencies FOR SELECT TO authenticated USING (true);
CREATE POLICY "Curators manage course competencies"
  ON public.course_competencies FOR ALL TO authenticated
  USING (private.is_competency_curator(auth.uid()))
  WITH CHECK (private.is_competency_curator(auth.uid()));

CREATE POLICY "Signed-in users read instructor competencies"
  ON public.instructor_competencies FOR SELECT TO authenticated USING (true);
CREATE POLICY "Curators manage instructor competencies"
  ON public.instructor_competencies FOR ALL TO authenticated
  USING (private.is_competency_curator(auth.uid()))
  WITH CHECK (private.is_competency_curator(auth.uid()));

-- 3. Backfill from approved teaching applications.
INSERT INTO public.instructor_competencies (user_id, competency, note)
SELECT ia.user_id, c, 'backfilled from approved application'
FROM public.instructor_applications ia
CROSS JOIN LATERAL unnest(ia.competencies) AS c
WHERE ia.status = 'approved' AND ia.user_id IS NOT NULL
ON CONFLICT (user_id, competency) DO NOTHING;

-- 4. Eligibility lookup for one class session.
CREATE OR REPLACE FUNCTION public.substitute_candidates(_session_id uuid)
RETURNS TABLE (
  user_id uuid,
  full_name text,
  competency_match boolean,
  taught_before boolean,
  matched_competencies public.competency_code[],
  score integer
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  WITH s AS (
    SELECT cs.id, cs.course_id, cs.instructor_id, cs.scheduled_date, cs.start_time, cs.end_time
    FROM public.class_sessions cs
    WHERE cs.id = _session_id
  ),
  required AS (
    SELECT array_agg(cc.competency) AS comps
    FROM public.course_competencies cc, s
    WHERE cc.course_id = s.course_id
  ),
  pool AS (
    SELECT DISTINCT ur.user_id
    FROM public.user_roles ur
    WHERE ur.role IN ('teacher', 'trainer')
  )
  SELECT
    p.user_id,
    COALESCE(pr.full_name_en, pr.full_name_ar, '') AS full_name,
    COALESCE(mc.comps, '{}'::public.competency_code[]) <> '{}'::public.competency_code[] AS competency_match,
    tb.taught AS taught_before,
    COALESCE(mc.comps, '{}'::public.competency_code[]) AS matched_competencies,
    (CASE WHEN tb.taught THEN 2 ELSE 0 END
      + COALESCE(array_length(mc.comps, 1), 0))::integer AS score
  FROM pool p
  CROSS JOIN s
  LEFT JOIN public.profiles pr ON pr.id = p.user_id
  LEFT JOIN LATERAL (
    SELECT array_agg(ic.competency) AS comps
    FROM public.instructor_competencies ic, required r
    WHERE ic.user_id = p.user_id
      AND r.comps IS NOT NULL
      AND ic.competency = ANY (r.comps)
  ) mc ON true
  LEFT JOIN LATERAL (
    SELECT EXISTS (
      SELECT 1 FROM public.course_instructors ci
      WHERE ci.course_id = s.course_id AND ci.teacher_id = p.user_id
    ) AS taught
  ) tb ON true
  WHERE p.user_id <> s.instructor_id
    -- must be qualified: holds a required competency, or has taught this course
    AND (tb.taught OR COALESCE(array_length(mc.comps, 1), 0) > 0)
    -- must not be on approved leave covering that date
    AND NOT EXISTS (
      SELECT 1 FROM public.requests rq
      WHERE rq.requester_id = p.user_id
        AND rq.type = 'leave'
        AND rq.status = 'approved'
        AND COALESCE(rq.metadata ->> 'start_date', rq.metadata ->> 'leave_start') IS NOT NULL
        AND s.scheduled_date
            BETWEEN (COALESCE(rq.metadata ->> 'start_date', rq.metadata ->> 'leave_start'))::date
                AND (COALESCE(rq.metadata ->> 'end_date', rq.metadata ->> 'leave_end',
                              rq.metadata ->> 'start_date', rq.metadata ->> 'leave_start'))::date
    )
    -- must not already be teaching an overlapping class
    AND NOT EXISTS (
      SELECT 1 FROM public.class_sessions other
      WHERE other.instructor_id = p.user_id
        AND other.is_cancelled = false
        AND other.scheduled_date = s.scheduled_date
        AND other.id <> s.id
        AND other.start_time < s.end_time
        AND other.end_time > s.start_time
    )
  ORDER BY score DESC, full_name ASC
  LIMIT 25
$$;
REVOKE ALL ON FUNCTION public.substitute_candidates(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.substitute_candidates(uuid) TO authenticated, service_role;