-- Phase 1, final step: destroy plaintext.
-- Verified before running: 0 rows in students, admissions, instructor_applications
-- and national_id_registry carried a national identifier, so the backfill was a
-- no-op and this drop loses no data. Plaintext remains recoverable only from
-- backups/PITR taken before this migration, until that window expires.

DELETE FROM public.national_id_registry WHERE national_id_hash IS NULL;

ALTER TABLE public.national_id_registry
  DROP CONSTRAINT national_id_registry_pkey,
  DROP COLUMN national_id_normalized,
  ALTER COLUMN national_id_hash SET NOT NULL,
  ADD PRIMARY KEY (national_id_hash);

-- `national_id_normalized` is generated from `national_id`, so it goes first.
ALTER TABLE public.students
  DROP COLUMN IF EXISTS national_id_normalized;
ALTER TABLE public.students
  DROP COLUMN IF EXISTS national_id;

ALTER TABLE public.instructor_applications
  DROP COLUMN IF EXISTS national_id_normalized;
ALTER TABLE public.instructor_applications
  DROP COLUMN IF EXISTS national_id;

ALTER TABLE public.admissions
  DROP COLUMN IF EXISTS applicant_national_id;