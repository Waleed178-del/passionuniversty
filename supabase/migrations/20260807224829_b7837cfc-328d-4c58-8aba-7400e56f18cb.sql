ALTER TABLE public.faculties ALTER COLUMN name_ar TYPE text COLLATE "ar-x-icu";
ALTER TABLE public.programs ALTER COLUMN name_ar TYPE text COLLATE "ar-x-icu";
ALTER TABLE public.courses ALTER COLUMN title_ar TYPE text COLLATE "ar-x-icu";
ALTER TABLE public.cms_pages ALTER COLUMN title_ar TYPE text COLLATE "ar-x-icu";
ALTER TABLE public.profiles ALTER COLUMN full_name_ar TYPE text COLLATE "ar-x-icu";