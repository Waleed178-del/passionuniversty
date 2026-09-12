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
  NEW.enrolled_at      := OLD.enrolled_at;

  NEW.national_id_enc    := OLD.national_id_enc;
  NEW.national_id_hash   := OLD.national_id_hash;
  NEW.national_id_last4  := OLD.national_id_last4;
  NEW.national_id_keyver := OLD.national_id_keyver;

  RETURN NEW;
END;
$function$;

UPDATE public.faculties SET code='CCA', name_ar='كلية الحاسبات والذكاء الاصطناعي', name_en='College of Computing and Artificial Intelligence' WHERE code='CAI';
UPDATE public.faculties SET code='CIBA', name_ar='كلية الإدارة والأعمال الدولية', name_en='College of International Business and Administration' WHERE code='IBA';
UPDATE public.faculties SET code='CEPS', name_ar='كلية العلوم التربوية والنفسية', name_en='College of Educational and Psychological Sciences' WHERE code='EPS';
UPDATE public.faculties SET code='CHSS', name_ar='كلية العلوم الإنسانية والاجتماعية', name_en='College of Humanities and Social Sciences' WHERE code='HSS';
UPDATE public.faculties SET code='CDIS', name_ar='كلية الدراسات الإسلامية التنموية', name_en='College of Developmental Islamic Studies' WHERE code='DIS';
UPDATE public.faculties SET name_ar='كلية تقنيات الإعلام والاتصال', name_en='College of Media and Communication Technologies' WHERE code='MCT';

INSERT INTO public.faculties (code, name_ar, name_en)
SELECT 'CPSD','كلية العلاقات الدبلوماسية والسياسية','College of Diplomatic and Political Relations'
WHERE NOT EXISTS (SELECT 1 FROM public.faculties WHERE code='CPSD');

UPDATE public.programs SET code='CCA-CS', name_ar='قسم علوم الحاسب', name_en='Department of Computer Science', degree_level='bachelor' WHERE code='CAI-SE';
UPDATE public.programs SET code='CCA-ITN', name_ar='قسم تكنولوجيا المعلومات والشبكات', name_en='Department of Information Technology and Networks', degree_level='bachelor' WHERE code='CAI-CLD';

INSERT INTO public.programs (faculty_id, code, name_ar, name_en, degree_level)
SELECT f.id, v.code, v.ar, v.en, 'bachelor'
FROM (VALUES
 ('CCA','CCA-CS','قسم علوم الحاسب','Department of Computer Science'),
 ('CCA','CCA-AI','قسم الذكاء الاصطناعي','Department of Artificial Intelligence'),
 ('CCA','CCA-IS','قسم نظم المعلومات','Department of Information Systems'),
 ('CCA','CCA-ITN','قسم تكنولوجيا المعلومات والشبكات','Department of Information Technology and Networks'),
 ('CCA','CCA-CSEC','قسم الأمن السيبراني','Department of Cybersecurity'),
 ('CIBA','CIBA-IBA','قسم إدارة الأعمال الدولية والمنظمات','International Business & Organizations'),
 ('CIBA','CIBA-DMT','قسم التسويق والتجارة الرقمية','Digital Marketing & Trade'),
 ('CIBA','CIBA-FIB','قسم المالية والمصرفية الدولية','International Finance & Banking'),
 ('CIBA','CIBA-QME','قسم إدارة الجودة والتميز المؤسسي','Quality Management & Institutional Excellence'),
 ('CIBA','CIBA-NE','قسم إدارة الاقتصاد الوطني','National Economy Management'),
 ('CIBA','CIBA-MIS','قسم نظم المعلومات الإدارية والتحول الرقمي','MIS & Digital Transformation'),
 ('CIBA','CIBA-AIS','قسم نظم المعلومات المحاسبية والذكاء الصنعي','Accounting Information Systems & AI'),
 ('CIBA','CIBA-BDA','قسم تحليل البيانات وعلوم الأعمال','Data Analytics & Business Science'),
 ('CIBA','CIBA-ACF','قسم المحاسبة والرقابة المالية','Accounting & Financial Control'),
 ('CIBA','CIBA-NFA','قسم النظم المالية والمحاسبية القومية','National Financial & Accounting Systems'),
 ('CIBA','CIBA-ICG','قسم الحوكمة والرقابة الداخلية','Governance & Internal Control'),
 ('CPSD','CPSD-DIP','قسم الدبلوماسية والعلاقات الدولية','Diplomacy & International Relations'),
 ('CPSD','CPSD-SEC','قسم الدراسات الأمنية والاستراتيجية','Security & Strategic Studies'),
 ('CPSD','CPSD-IPE','قسم الاقتصاد السياسي الدولي','International Political Economy'),
 ('CPSD','CPSD-GPP','قسم الحكم والسياسات العامة','Governance & Public Policy'),
 ('MCT','MCT-DAI','قسم الإعلام الرقمي والذكاء الاصطناعي','Digital Media & Artificial Intelligence'),
 ('MCT','MCT-VIP','قسم الإنتاج المرئي والمسموع','Visual & Audio Production'),
 ('MCT','MCT-SCI','قسم الاتصال الاستراتيجي والعلاقات العامة','Strategic Communication & Public Relations'),
 ('MCT','MCT-RMD','قسم الصحافة وإدارة غرف الأخبار','Journalism & Newsroom Management'),
 ('CEPS','CEPS-SPE','قسم التربية الخاصة','Special Education'),
 ('CEPS','CEPS-PSY','قسم علم النفس والإرشاد','Psychology & Counselling'),
 ('CEPS','CEPS-EDT','قسم تقنيات التعليم والتعلم الرقمي','Educational Technology & Digital Learning'),
 ('CEPS','CEPS-EDL','قسم القيادة والإدارة التربوية','Educational Leadership & Administration'),
 ('CEPS','CEPS-EPD','قسم علم النفس التنموي والتربوي','Developmental & Educational Psychology'),
 ('CHSS','CHSS-COG','قسم العلوم المعرفية','Cognitive Sciences'),
 ('CHSS','CHSS-ANT','قسم الأنثروبولوجيا والدراسات الثقافية','Anthropology & Cultural Studies'),
 ('CHSS','CHSS-PSW','قسم الخدمة الاجتماعية والدعم النفسي','Social Work & Psychosocial Support'),
 ('CHSS','CHSS-UDP','قسم التنمية الحضرية والسكانية','Urban & Population Development'),
 ('CHSS','CHSS-LNG','قسم اللغات والدراسات الترجمية','Languages & Translation Studies'),
 ('CDIS','CDIS-QUR','القرآن وعلومه والدراسات المعاصرة','Quranic Studies & Modern Context'),
 ('CDIS','CDIS-REV','وحدة الرسالة والتاريخ النبوي','Unity of Revelation & Prophetic History'),
 ('CDIS','CDIS-ICL','العقيدة ومقارنة الأيديولوجيات','Aqeedah & Comparative Ideologies'),
 ('CDIS','CDIS-CIV','الحضارة الإسلامية وإحياء التراث','Islamic Civilization & Heritage Revival'),
 ('CDIS','CDIS-ECO','الاقتصاد الإسلامي والتنمية','Islamic Economics & Development'),
 ('CDIS','CDIS-SOC','البنيان الاجتماعي الإسلامي','Islamic Social Structure')
) AS v(fcode, code, ar, en)
JOIN public.faculties f ON f.code = v.fcode
WHERE NOT EXISTS (SELECT 1 FROM public.programs p WHERE p.code = v.code);

DELETE FROM public.programs
WHERE code IS NULL
   OR code NOT LIKE ANY (ARRAY['CCA-%','CIBA-%','CPSD-%','MCT-%','CEPS-%','CHSS-%','CDIS-%']);