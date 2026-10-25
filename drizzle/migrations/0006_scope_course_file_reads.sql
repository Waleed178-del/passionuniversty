CREATE FUNCTION public.can_read_course_file(_path text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT EXISTS (SELECT 1 FROM public.course_content c WHERE (c.file_url='media::'||_path OR c.video_url='media::'||_path) AND public.can_read_learning_scope(c.course_id,c.term_id,c.target_student_ids));
$$;
REVOKE ALL ON FUNCTION public.can_read_course_file(text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.can_read_course_file(text) TO authenticated,service_role;
CREATE POLICY "Enforce scoped course files" ON storage.objects AS RESTRICTIVE FOR SELECT TO authenticated USING (bucket_id <> 'media' OR (storage.foldername(name))[1] <> 'course' OR owner=auth.uid() OR private.can_grade_course(auth.uid(),private.uuid_or_null((storage.foldername(name))[2])) OR public.can_read_course_file(name));