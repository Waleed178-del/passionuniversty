export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      academic_terms: {
        Row: {
          created_at: string
          end_date: string
          id: string
          is_active: boolean
          name_ar: string
          name_en: string
          start_date: string
        }
        Insert: {
          created_at?: string
          end_date: string
          id?: string
          is_active?: boolean
          name_ar: string
          name_en: string
          start_date: string
        }
        Update: {
          created_at?: string
          end_date?: string
          id?: string
          is_active?: boolean
          name_ar?: string
          name_en?: string
          start_date?: string
        }
        Relationships: []
      }
      admissions: {
        Row: {
          created_at: string
          decision_date: string | null
          id: string
          notes: string | null
          status: Database["public"]["Enums"]["admission_status"]
          student_id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          decision_date?: string | null
          id?: string
          notes?: string | null
          status?: Database["public"]["Enums"]["admission_status"]
          student_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          decision_date?: string | null
          id?: string
          notes?: string | null
          status?: Database["public"]["Enums"]["admission_status"]
          student_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "admissions_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "content_visibility"
            referencedColumns: ["student_id"]
          },
          {
            foreignKeyName: "admissions_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_usage: {
        Row: {
          created_at: string
          id: string
          prompt_chars: number
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          prompt_chars?: number
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          prompt_chars?: number
          user_id?: string
        }
        Relationships: []
      }
      assignment_submissions: {
        Row: {
          assignment_id: string
          content: string | null
          feedback: string | null
          file_url: string | null
          graded_at: string | null
          graded_by: string | null
          id: string
          score: number | null
          student_id: string
          submitted_at: string
        }
        Insert: {
          assignment_id: string
          content?: string | null
          feedback?: string | null
          file_url?: string | null
          graded_at?: string | null
          graded_by?: string | null
          id?: string
          score?: number | null
          student_id: string
          submitted_at?: string
        }
        Update: {
          assignment_id?: string
          content?: string | null
          feedback?: string | null
          file_url?: string | null
          graded_at?: string | null
          graded_by?: string | null
          id?: string
          score?: number | null
          student_id?: string
          submitted_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "assignment_submissions_assignment_id_fkey"
            columns: ["assignment_id"]
            isOneToOne: false
            referencedRelation: "assignments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assignment_submissions_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "content_visibility"
            referencedColumns: ["student_id"]
          },
          {
            foreignKeyName: "assignment_submissions_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      assignments: {
        Row: {
          category_id: string | null
          course_id: string
          created_at: string
          created_by: string | null
          description: string | null
          due_date: string
          grades_released: boolean
          id: string
          max_score: number
          title_ar: string
          title_en: string | null
        }
        Insert: {
          category_id?: string | null
          course_id: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          due_date: string
          grades_released?: boolean
          id?: string
          max_score?: number
          title_ar: string
          title_en?: string | null
        }
        Update: {
          category_id?: string | null
          course_id?: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          due_date?: string
          grades_released?: boolean
          id?: string
          max_score?: number
          title_ar?: string
          title_en?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "assignments_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "course_grade_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assignments_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_log: {
        Row: {
          action: string
          actor_id: string | null
          created_at: string
          entity: string
          entity_id: string | null
          id: string
          metadata: Json | null
        }
        Insert: {
          action: string
          actor_id?: string | null
          created_at?: string
          entity: string
          entity_id?: string | null
          id?: string
          metadata?: Json | null
        }
        Update: {
          action?: string
          actor_id?: string | null
          created_at?: string
          entity?: string
          entity_id?: string | null
          id?: string
          metadata?: Json | null
        }
        Relationships: []
      }
      cms_pages: {
        Row: {
          body_ar: string | null
          body_en: string | null
          id: string
          is_published: boolean
          slug: string
          title_ar: string
          title_en: string
          updated_at: string
        }
        Insert: {
          body_ar?: string | null
          body_en?: string | null
          id?: string
          is_published?: boolean
          slug: string
          title_ar: string
          title_en: string
          updated_at?: string
        }
        Update: {
          body_ar?: string | null
          body_en?: string | null
          id?: string
          is_published?: boolean
          slug?: string
          title_ar?: string
          title_en?: string
          updated_at?: string
        }
        Relationships: []
      }
      conversation_participants: {
        Row: {
          conversation_id: string
          joined_at: string
          last_read_at: string | null
          user_id: string
        }
        Insert: {
          conversation_id: string
          joined_at?: string
          last_read_at?: string | null
          user_id: string
        }
        Update: {
          conversation_id?: string
          joined_at?: string
          last_read_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "conversation_participants_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      conversations: {
        Row: {
          created_at: string
          created_by: string
          id: string
          is_group: boolean
          title: string | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          created_by: string
          id?: string
          is_group?: boolean
          title?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string
          id?: string
          is_group?: boolean
          title?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      course_content: {
        Row: {
          body: string | null
          course_id: string
          created_at: string
          created_by: string | null
          file_url: string | null
          id: string
          order: number
          title_ar: string
          title_en: string | null
          type: Database["public"]["Enums"]["content_type"]
          video_url: string | null
        }
        Insert: {
          body?: string | null
          course_id: string
          created_at?: string
          created_by?: string | null
          file_url?: string | null
          id?: string
          order?: number
          title_ar: string
          title_en?: string | null
          type: Database["public"]["Enums"]["content_type"]
          video_url?: string | null
        }
        Update: {
          body?: string | null
          course_id?: string
          created_at?: string
          created_by?: string | null
          file_url?: string | null
          id?: string
          order?: number
          title_ar?: string
          title_en?: string | null
          type?: Database["public"]["Enums"]["content_type"]
          video_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "course_content_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
        ]
      }
      course_grade_categories: {
        Row: {
          course_id: string
          created_at: string
          id: string
          name_ar: string
          name_en: string | null
          position: number
          updated_at: string
          weight: number
        }
        Insert: {
          course_id: string
          created_at?: string
          id?: string
          name_ar: string
          name_en?: string | null
          position?: number
          updated_at?: string
          weight: number
        }
        Update: {
          course_id?: string
          created_at?: string
          id?: string
          name_ar?: string
          name_en?: string | null
          position?: number
          updated_at?: string
          weight?: number
        }
        Relationships: [
          {
            foreignKeyName: "course_grade_categories_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
        ]
      }
      course_instructors: {
        Row: {
          course_id: string
          id: string
          teacher_id: string
          term_id: string
        }
        Insert: {
          course_id: string
          id?: string
          teacher_id: string
          term_id: string
        }
        Update: {
          course_id?: string
          id?: string
          teacher_id?: string
          term_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "course_instructors_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "course_instructors_term_id_fkey"
            columns: ["term_id"]
            isOneToOne: false
            referencedRelation: "academic_terms"
            referencedColumns: ["id"]
          },
        ]
      }
      courses: {
        Row: {
          code: string
          created_at: string
          credits: number
          description_ar: string | null
          description_en: string | null
          id: string
          program_id: string
          title_ar: string
          title_en: string
        }
        Insert: {
          code: string
          created_at?: string
          credits?: number
          description_ar?: string | null
          description_en?: string | null
          id?: string
          program_id: string
          title_ar: string
          title_en: string
        }
        Update: {
          code?: string
          created_at?: string
          credits?: number
          description_ar?: string | null
          description_en?: string | null
          id?: string
          program_id?: string
          title_ar?: string
          title_en?: string
        }
        Relationships: [
          {
            foreignKeyName: "courses_program_id_fkey"
            columns: ["program_id"]
            isOneToOne: false
            referencedRelation: "programs"
            referencedColumns: ["id"]
          },
        ]
      }
      email_templates: {
        Row: {
          body_ar: string
          body_en: string
          created_at: string
          id: string
          key: string
          subject_ar: string
          subject_en: string
          updated_at: string
        }
        Insert: {
          body_ar: string
          body_en: string
          created_at?: string
          id?: string
          key: string
          subject_ar: string
          subject_en: string
          updated_at?: string
        }
        Update: {
          body_ar?: string
          body_en?: string
          created_at?: string
          id?: string
          key?: string
          subject_ar?: string
          subject_en?: string
          updated_at?: string
        }
        Relationships: []
      }
      enrollments: {
        Row: {
          computed_at: string | null
          computed_total: number | null
          course_id: string
          created_at: string
          final_released: boolean
          grade: number | null
          grade_code: string | null
          grade_letter: string | null
          id: string
          student_id: string
          term_id: string
        }
        Insert: {
          computed_at?: string | null
          computed_total?: number | null
          course_id: string
          created_at?: string
          final_released?: boolean
          grade?: number | null
          grade_code?: string | null
          grade_letter?: string | null
          id?: string
          student_id: string
          term_id: string
        }
        Update: {
          computed_at?: string | null
          computed_total?: number | null
          course_id?: string
          created_at?: string
          final_released?: boolean
          grade?: number | null
          grade_code?: string | null
          grade_letter?: string | null
          id?: string
          student_id?: string
          term_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "enrollments_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "enrollments_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "content_visibility"
            referencedColumns: ["student_id"]
          },
          {
            foreignKeyName: "enrollments_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "enrollments_term_id_fkey"
            columns: ["term_id"]
            isOneToOne: false
            referencedRelation: "academic_terms"
            referencedColumns: ["id"]
          },
        ]
      }
      exam_answer_grades: {
        Row: {
          attempt_id: string
          comment: string | null
          created_at: string
          graded_at: string | null
          graded_by: string | null
          id: string
          is_auto: boolean
          max_score: number
          question_id: string
          released: boolean
          score: number | null
          updated_at: string
        }
        Insert: {
          attempt_id: string
          comment?: string | null
          created_at?: string
          graded_at?: string | null
          graded_by?: string | null
          id?: string
          is_auto?: boolean
          max_score?: number
          question_id: string
          released?: boolean
          score?: number | null
          updated_at?: string
        }
        Update: {
          attempt_id?: string
          comment?: string | null
          created_at?: string
          graded_at?: string | null
          graded_by?: string | null
          id?: string
          is_auto?: boolean
          max_score?: number
          question_id?: string
          released?: boolean
          score?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "exam_answer_grades_attempt_id_fkey"
            columns: ["attempt_id"]
            isOneToOne: false
            referencedRelation: "exam_attempts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exam_answer_grades_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "question_bank"
            referencedColumns: ["id"]
          },
        ]
      }
      exam_attempt_questions: {
        Row: {
          attempt_id: string
          created_at: string
          id: string
          points: number
          position: number
          question_id: string
          section_id: string | null
        }
        Insert: {
          attempt_id: string
          created_at?: string
          id?: string
          points?: number
          position?: number
          question_id: string
          section_id?: string | null
        }
        Update: {
          attempt_id?: string
          created_at?: string
          id?: string
          points?: number
          position?: number
          question_id?: string
          section_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "exam_attempt_questions_attempt_id_fkey"
            columns: ["attempt_id"]
            isOneToOne: false
            referencedRelation: "exam_attempts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exam_attempt_questions_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "question_bank"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exam_attempt_questions_section_id_fkey"
            columns: ["section_id"]
            isOneToOne: false
            referencedRelation: "exam_sections"
            referencedColumns: ["id"]
          },
        ]
      }
      exam_attempts: {
        Row: {
          answers: Json | null
          exam_id: string
          graded_at: string | null
          id: string
          locked: boolean
          locked_at: string | null
          locked_reason: string | null
          mfa_verified: boolean
          started_at: string
          student_id: string
          submitted_at: string | null
          violation_count: number
          void_reason: string | null
          voided: boolean
        }
        Insert: {
          answers?: Json | null
          exam_id: string
          graded_at?: string | null
          id?: string
          locked?: boolean
          locked_at?: string | null
          locked_reason?: string | null
          mfa_verified?: boolean
          started_at?: string
          student_id: string
          submitted_at?: string | null
          violation_count?: number
          void_reason?: string | null
          voided?: boolean
        }
        Update: {
          answers?: Json | null
          exam_id?: string
          graded_at?: string | null
          id?: string
          locked?: boolean
          locked_at?: string | null
          locked_reason?: string | null
          mfa_verified?: boolean
          started_at?: string
          student_id?: string
          submitted_at?: string | null
          violation_count?: number
          void_reason?: string | null
          voided?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "exam_attempts_exam_id_fkey"
            columns: ["exam_id"]
            isOneToOne: false
            referencedRelation: "exams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exam_attempts_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "content_visibility"
            referencedColumns: ["student_id"]
          },
          {
            foreignKeyName: "exam_attempts_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      exam_questions: {
        Row: {
          display_order: number
          exam_id: string
          id: string
          question_id: string
          section_id: string | null
        }
        Insert: {
          display_order?: number
          exam_id: string
          id?: string
          question_id: string
          section_id?: string | null
        }
        Update: {
          display_order?: number
          exam_id?: string
          id?: string
          question_id?: string
          section_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "exam_questions_exam_id_fkey"
            columns: ["exam_id"]
            isOneToOne: false
            referencedRelation: "exams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exam_questions_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "question_bank"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exam_questions_section_id_fkey"
            columns: ["section_id"]
            isOneToOne: false
            referencedRelation: "exam_sections"
            referencedColumns: ["id"]
          },
        ]
      }
      exam_results: {
        Row: {
          attempt_id: string
          finalized: boolean
          graded_at: string
          graded_by: string | null
          id: string
          max_score: number
          score: number
        }
        Insert: {
          attempt_id: string
          finalized?: boolean
          graded_at?: string
          graded_by?: string | null
          id?: string
          max_score: number
          score: number
        }
        Update: {
          attempt_id?: string
          finalized?: boolean
          graded_at?: string
          graded_by?: string | null
          id?: string
          max_score?: number
          score?: number
        }
        Relationships: [
          {
            foreignKeyName: "exam_results_attempt_id_fkey"
            columns: ["attempt_id"]
            isOneToOne: true
            referencedRelation: "exam_attempts"
            referencedColumns: ["id"]
          },
        ]
      }
      exam_sections: {
        Row: {
          created_at: string
          difficulty: Database["public"]["Enums"]["question_difficulty"] | null
          draw_count: number | null
          exam_id: string
          id: string
          points_per_question: number | null
          position: number
          shuffle: boolean
          title_ar: string
          title_en: string | null
        }
        Insert: {
          created_at?: string
          difficulty?: Database["public"]["Enums"]["question_difficulty"] | null
          draw_count?: number | null
          exam_id: string
          id?: string
          points_per_question?: number | null
          position?: number
          shuffle?: boolean
          title_ar: string
          title_en?: string | null
        }
        Update: {
          created_at?: string
          difficulty?: Database["public"]["Enums"]["question_difficulty"] | null
          draw_count?: number | null
          exam_id?: string
          id?: string
          points_per_question?: number | null
          position?: number
          shuffle?: boolean
          title_ar?: string
          title_en?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "exam_sections_exam_id_fkey"
            columns: ["exam_id"]
            isOneToOne: false
            referencedRelation: "exams"
            referencedColumns: ["id"]
          },
        ]
      }
      exam_violations: {
        Row: {
          attempt_id: string
          created_at: string
          detail: Json | null
          id: string
          kind: string
          severity: string
        }
        Insert: {
          attempt_id: string
          created_at?: string
          detail?: Json | null
          id?: string
          kind: string
          severity?: string
        }
        Update: {
          attempt_id?: string
          created_at?: string
          detail?: Json | null
          id?: string
          kind?: string
          severity?: string
        }
        Relationships: [
          {
            foreignKeyName: "exam_violations_attempt_id_fkey"
            columns: ["attempt_id"]
            isOneToOne: false
            referencedRelation: "exam_attempts"
            referencedColumns: ["id"]
          },
        ]
      }
      exams: {
        Row: {
          category_id: string | null
          course_id: string
          created_at: string
          duration_minutes: number
          ends_at: string | null
          enforce_lock: boolean
          grades_released: boolean
          id: string
          is_published: boolean
          require_fullscreen: boolean
          requires_mfa: boolean
          shuffle_questions: boolean
          starts_at: string | null
          term_id: string
          title_ar: string
          title_en: string | null
          violation_threshold: number
        }
        Insert: {
          category_id?: string | null
          course_id: string
          created_at?: string
          duration_minutes?: number
          ends_at?: string | null
          enforce_lock?: boolean
          grades_released?: boolean
          id?: string
          is_published?: boolean
          require_fullscreen?: boolean
          requires_mfa?: boolean
          shuffle_questions?: boolean
          starts_at?: string | null
          term_id: string
          title_ar: string
          title_en?: string | null
          violation_threshold?: number
        }
        Update: {
          category_id?: string | null
          course_id?: string
          created_at?: string
          duration_minutes?: number
          ends_at?: string | null
          enforce_lock?: boolean
          grades_released?: boolean
          id?: string
          is_published?: boolean
          require_fullscreen?: boolean
          requires_mfa?: boolean
          shuffle_questions?: boolean
          starts_at?: string | null
          term_id?: string
          title_ar?: string
          title_en?: string | null
          violation_threshold?: number
        }
        Relationships: [
          {
            foreignKeyName: "exams_category_fk"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "course_grade_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exams_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exams_term_id_fkey"
            columns: ["term_id"]
            isOneToOne: false
            referencedRelation: "academic_terms"
            referencedColumns: ["id"]
          },
        ]
      }
      faculties: {
        Row: {
          code: string | null
          created_at: string
          id: string
          name_ar: string
          name_en: string
        }
        Insert: {
          code?: string | null
          created_at?: string
          id?: string
          name_ar: string
          name_en: string
        }
        Update: {
          code?: string | null
          created_at?: string
          id?: string
          name_ar?: string
          name_en?: string
        }
        Relationships: []
      }
      knowledge_base: {
        Row: {
          content_ar: string
          content_en: string
          created_at: string
          id: string
          tags: string[] | null
          topic: string
          updated_at: string
        }
        Insert: {
          content_ar: string
          content_en: string
          created_at?: string
          id?: string
          tags?: string[] | null
          topic: string
          updated_at?: string
        }
        Update: {
          content_ar?: string
          content_en?: string
          created_at?: string
          id?: string
          tags?: string[] | null
          topic?: string
          updated_at?: string
        }
        Relationships: []
      }
      messages: {
        Row: {
          body: string
          conversation_id: string
          created_at: string
          id: string
          sender_id: string
        }
        Insert: {
          body: string
          conversation_id: string
          created_at?: string
          id?: string
          sender_id: string
        }
        Update: {
          body?: string
          conversation_id?: string
          created_at?: string
          id?: string
          sender_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      mfa_recovery_codes: {
        Row: {
          code_hash: string
          created_at: string
          id: string
          used_at: string | null
          user_id: string
        }
        Insert: {
          code_hash: string
          created_at?: string
          id?: string
          used_at?: string | null
          user_id: string
        }
        Update: {
          code_hash?: string
          created_at?: string
          id?: string
          used_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      notifications: {
        Row: {
          created_at: string
          id: string
          link: string | null
          message: string
          read_at: string | null
          source_system: Database["public"]["Enums"]["notification_source"]
          title: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          link?: string | null
          message: string
          read_at?: string | null
          source_system?: Database["public"]["Enums"]["notification_source"]
          title: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          link?: string | null
          message?: string
          read_at?: string | null
          source_system?: Database["public"]["Enums"]["notification_source"]
          title?: string
          user_id?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          email: string | null
          full_name_ar: string | null
          full_name_en: string | null
          id: string
          locale: string
          mfa_enabled: boolean
          phone: string | null
          updated_at: string
        }
        Insert: {
          avatar_url?: string | null
          created_at?: string
          email?: string | null
          full_name_ar?: string | null
          full_name_en?: string | null
          id: string
          locale?: string
          mfa_enabled?: boolean
          phone?: string | null
          updated_at?: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          email?: string | null
          full_name_ar?: string | null
          full_name_en?: string | null
          id?: string
          locale?: string
          mfa_enabled?: boolean
          phone?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      programs: {
        Row: {
          code: string | null
          created_at: string
          degree_level: string | null
          faculty_id: string
          id: string
          name_ar: string
          name_en: string
        }
        Insert: {
          code?: string | null
          created_at?: string
          degree_level?: string | null
          faculty_id: string
          id?: string
          name_ar: string
          name_en: string
        }
        Update: {
          code?: string | null
          created_at?: string
          degree_level?: string | null
          faculty_id?: string
          id?: string
          name_ar?: string
          name_en?: string
        }
        Relationships: [
          {
            foreignKeyName: "programs_faculty_id_fkey"
            columns: ["faculty_id"]
            isOneToOne: false
            referencedRelation: "faculties"
            referencedColumns: ["id"]
          },
        ]
      }
      question_bank: {
        Row: {
          choices: Json | null
          correct_answer: Json | null
          course_id: string
          created_at: string
          created_by: string | null
          difficulty: Database["public"]["Enums"]["question_difficulty"]
          id: string
          points: number
          prompt: string
          type: Database["public"]["Enums"]["question_type"]
        }
        Insert: {
          choices?: Json | null
          correct_answer?: Json | null
          course_id: string
          created_at?: string
          created_by?: string | null
          difficulty?: Database["public"]["Enums"]["question_difficulty"]
          id?: string
          points?: number
          prompt: string
          type: Database["public"]["Enums"]["question_type"]
        }
        Update: {
          choices?: Json | null
          correct_answer?: Json | null
          course_id?: string
          created_at?: string
          created_by?: string | null
          difficulty?: Database["public"]["Enums"]["question_difficulty"]
          id?: string
          points?: number
          prompt?: string
          type?: Database["public"]["Enums"]["question_type"]
        }
        Relationships: [
          {
            foreignKeyName: "question_bank_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
        ]
      }
      rate_limit_events: {
        Row: {
          bucket: string
          created_at: string
          id: string
          metadata: Json | null
          subject: string
          user_id: string | null
          weight: number
        }
        Insert: {
          bucket: string
          created_at?: string
          id?: string
          metadata?: Json | null
          subject: string
          user_id?: string | null
          weight?: number
        }
        Update: {
          bucket?: string
          created_at?: string
          id?: string
          metadata?: Json | null
          subject?: string
          user_id?: string | null
          weight?: number
        }
        Relationships: []
      }
      request_history: {
        Row: {
          action: string
          actor_id: string | null
          created_at: string
          id: string
          note: string | null
          request_id: string
          stage: string
        }
        Insert: {
          action: string
          actor_id?: string | null
          created_at?: string
          id?: string
          note?: string | null
          request_id: string
          stage: string
        }
        Update: {
          action?: string
          actor_id?: string | null
          created_at?: string
          id?: string
          note?: string | null
          request_id?: string
          stage?: string
        }
        Relationships: [
          {
            foreignKeyName: "request_history_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "requests"
            referencedColumns: ["id"]
          },
        ]
      }
      request_payments: {
        Row: {
          amount: number
          confirmed_by: string | null
          created_at: string
          currency: string
          id: string
          paid_at: string | null
          reference: string | null
          request_id: string
          status: string
          updated_at: string
        }
        Insert: {
          amount?: number
          confirmed_by?: string | null
          created_at?: string
          currency?: string
          id?: string
          paid_at?: string | null
          reference?: string | null
          request_id: string
          status?: string
          updated_at?: string
        }
        Update: {
          amount?: number
          confirmed_by?: string | null
          created_at?: string
          currency?: string
          id?: string
          paid_at?: string | null
          reference?: string | null
          request_id?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "request_payments_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "requests"
            referencedColumns: ["id"]
          },
        ]
      }
      requests: {
        Row: {
          created_at: string
          current_stage: string
          description: string | null
          id: string
          metadata: Json | null
          requester_id: string
          status: Database["public"]["Enums"]["request_status"]
          title: string
          type: Database["public"]["Enums"]["request_type"]
          updated_at: string
        }
        Insert: {
          created_at?: string
          current_stage?: string
          description?: string | null
          id?: string
          metadata?: Json | null
          requester_id: string
          status?: Database["public"]["Enums"]["request_status"]
          title: string
          type: Database["public"]["Enums"]["request_type"]
          updated_at?: string
        }
        Update: {
          created_at?: string
          current_stage?: string
          description?: string | null
          id?: string
          metadata?: Json | null
          requester_id?: string
          status?: Database["public"]["Enums"]["request_status"]
          title?: string
          type?: Database["public"]["Enums"]["request_type"]
          updated_at?: string
        }
        Relationships: []
      }
      roles_permissions: {
        Row: {
          action: string
          id: string
          resource: string
          role: Database["public"]["Enums"]["app_role"]
        }
        Insert: {
          action: string
          id?: string
          resource: string
          role: Database["public"]["Enums"]["app_role"]
        }
        Update: {
          action?: string
          id?: string
          resource?: string
          role?: Database["public"]["Enums"]["app_role"]
        }
        Relationships: []
      }
      student_documents: {
        Row: {
          created_at: string
          file_path: string
          id: string
          kind: string
          student_id: string
          title: string
          updated_at: string
          uploaded_by: string | null
        }
        Insert: {
          created_at?: string
          file_path: string
          id?: string
          kind?: string
          student_id: string
          title: string
          updated_at?: string
          uploaded_by?: string | null
        }
        Update: {
          created_at?: string
          file_path?: string
          id?: string
          kind?: string
          student_id?: string
          title?: string
          updated_at?: string
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "student_documents_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "content_visibility"
            referencedColumns: ["student_id"]
          },
          {
            foreignKeyName: "student_documents_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      students: {
        Row: {
          academic_stage: string | null
          admission_status: Database["public"]["Enums"]["admission_status"]
          created_at: string
          enrolled_at: string | null
          id: string
          nationality: string | null
          program_id: string | null
          student_number: string
          updated_at: string
          user_id: string
        }
        Insert: {
          academic_stage?: string | null
          admission_status?: Database["public"]["Enums"]["admission_status"]
          created_at?: string
          enrolled_at?: string | null
          id?: string
          nationality?: string | null
          program_id?: string | null
          student_number: string
          updated_at?: string
          user_id: string
        }
        Update: {
          academic_stage?: string | null
          admission_status?: Database["public"]["Enums"]["admission_status"]
          created_at?: string
          enrolled_at?: string | null
          id?: string
          nationality?: string | null
          program_id?: string | null
          student_number?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "students_program_id_fkey"
            columns: ["program_id"]
            isOneToOne: false
            referencedRelation: "programs"
            referencedColumns: ["id"]
          },
        ]
      }
      transcripts: {
        Row: {
          generated_at: string
          id: string
          snapshot_json: Json
          student_id: string
        }
        Insert: {
          generated_at?: string
          id?: string
          snapshot_json: Json
          student_id: string
        }
        Update: {
          generated_at?: string
          id?: string
          snapshot_json?: Json
          student_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "transcripts_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "content_visibility"
            referencedColumns: ["student_id"]
          },
          {
            foreignKeyName: "transcripts_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      content_visibility: {
        Row: {
          course_id: string | null
          student_id: string | null
          student_user_id: string | null
        }
        Relationships: [
          {
            foreignKeyName: "enrollments_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      [_ in never]: never
    }
    Enums: {
      admission_status:
        | "submitted"
        | "under_review"
        | "conditional_accept"
        | "final_accept"
        | "rejected"
      app_role:
        | "student"
        | "teacher"
        | "staff"
        | "trainer"
        | "company"
        | "super_admin"
      content_type: "text" | "file" | "video" | "mixed"
      notification_source:
        | "sis"
        | "lms"
        | "exams"
        | "requests"
        | "system"
        | "mail"
      question_difficulty: "easy" | "medium" | "hard"
      question_type:
        | "mcq_single"
        | "mcq_multi"
        | "true_false"
        | "short_answer"
        | "essay"
      request_status: "open" | "in_review" | "approved" | "rejected" | "closed"
      request_type:
        | "document"
        | "grade_objection"
        | "grievance"
        | "scholarship"
        | "other"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      admission_status: [
        "submitted",
        "under_review",
        "conditional_accept",
        "final_accept",
        "rejected",
      ],
      app_role: [
        "student",
        "teacher",
        "staff",
        "trainer",
        "company",
        "super_admin",
      ],
      content_type: ["text", "file", "video", "mixed"],
      notification_source: [
        "sis",
        "lms",
        "exams",
        "requests",
        "system",
        "mail",
      ],
      question_difficulty: ["easy", "medium", "hard"],
      question_type: [
        "mcq_single",
        "mcq_multi",
        "true_false",
        "short_answer",
        "essay",
      ],
      request_status: ["open", "in_review", "approved", "rejected", "closed"],
      request_type: [
        "document",
        "grade_objection",
        "grievance",
        "scholarship",
        "other",
      ],
    },
  },
} as const
