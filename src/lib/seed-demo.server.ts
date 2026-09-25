/**
 * One-shot demo dataset builder.
 *
 * Phase 4 dashboards and the student record page read real rows, and the
 * database shipped empty, so this creates a coherent slice of a live term:
 * accounts for every role, students with enrollments and released grades,
 * attendance (including threshold breaches), invoices with payments, and
 * requests parked at different approval stages.
 *
 * Server-only: it uses the service-role client to create auth accounts, which
 * no browser path may ever reach. Idempotent — it bails out if the demo
 * students already exist.
 */
import { letterForGrade } from "@/lib/grading";

/**
 * Demo accounts need a password, but a shared literal in source would be a
 * working credential anyone with repo access could use. Generate a fresh
 * random password per seeding run instead; it is returned once to the
 * super admin who ran the seeder and never stored in code.
 */
function generateDemoPassword(): string {
  const env = process.env["DEMO_SEED_PASSWORD"];
  if (env && env.length >= 12) return env;
  return `Demo-${crypto.randomUUID()}!`;
}

const DEMO_DOMAIN = "demo.passion.edu";

const TERM_PAST = "11111111-1111-4111-8111-000000000001";
const TERM_ACTIVE = "11111111-1111-4111-8111-000000000002";

const DEMO_COURSE_CODES = [
  "CS101",
  "CS102",
  "CS201",
  "CS202",
  "CS210",
  "CS301",
  "DS101",
  "DS201",
  "SEC101",
  "AI101",
];

const ROOMS = [
  "22222222-2222-4222-8222-000000000011",
  "22222222-2222-4222-8222-000000000012",
  "22222222-2222-4222-8222-000000000013",
];

/** Deterministic 0..1 generator so re-seeding a fresh database looks identical. */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

const STUDENT_NAMES: Array<[string, string]> = [
  ["أحمد الحلبي", "Ahmad Al-Halabi"],
  ["ليلى خوري", "Layla Khoury"],
  ["عمر السيد", "Omar Al-Sayed"],
  ["نور الدين حمدان", "Nour Hamdan"],
  ["ريم العلي", "Reem Al-Ali"],
  ["يوسف مرعي", "Youssef Marei"],
  ["سارة الحمصي", "Sara Al-Homsi"],
  ["كريم دياب", "Karim Diab"],
  ["مريم شاهين", "Maryam Shaheen"],
  ["حسن الأتاسي", "Hassan Al-Atassi"],
  ["دانا الخطيب", "Dana Al-Khatib"],
  ["طارق منصور", "Tarek Mansour"],
  ["هبة النجار", "Hiba Al-Najjar"],
  ["زيد العمري", "Zaid Al-Omari"],
  ["لمى الصباغ", "Lama Al-Sabbagh"],
  ["فادي جبران", "Fadi Jibran"],
  ["رنا القاسم", "Rana Al-Qasem"],
  ["باسل الشامي", "Basel Al-Shami"],
  ["جنى الرفاعي", "Jana Al-Rifai"],
  ["سامر عبود", "Samer Abboud"],
];

const STAFF_ACCOUNTS = [
  { key: "teacher1", ar: "د. سليم حداد", en: "Dr. Salim Haddad", roles: ["teacher"] },
  { key: "teacher2", ar: "د. هالة عيسى", en: "Dr. Hala Issa", roles: ["teacher"] },
  {
    key: "registrar",
    ar: "أمين السجلات",
    en: "Maha Fares (Registrar)",
    roles: ["staff", "registrar"],
  },
  { key: "dean", ar: "عميد الكلية", en: "Prof. Nabil Aziz (Dean)", roles: ["staff", "dean"] },
  {
    key: "depthead",
    ar: "رئيس القسم",
    en: "Dr. Rami Sleiman (Dept. Head)",
    roles: ["staff", "department_head"],
  },
];

type Admin = {
  from: (t: string) => any;
  auth: { admin: { createUser: (a: any) => Promise<any>; listUsers: (a?: any) => Promise<any> } };
};

async function ensureUser(
  admin: Admin,
  email: string,
  nameAr: string,
  nameEn: string,
  password: string,
) {
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name_ar: nameAr, full_name_en: nameEn },
  });
  if (error) {
    // Already registered: look the account up instead of failing the whole seed.
    const { data: list } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
    const found = (list?.users ?? []).find((u: { email?: string }) => u.email === email);
    if (found) return found.id as string;
    throw error;
  }
  return data.user.id as string;
}

export async function seedDemoData(admin: Admin) {
  // ---- guard: already seeded? ----
  const { count } = await admin.from("students").select("id", { count: "exact", head: true });
  if ((count ?? 0) > 0) {
    return { seeded: false, reason: "students_already_exist", students: count ?? 0 };
  }

  const { data: courses } = await admin
    .from("courses")
    .select("id, code, credits, program_id")
    .in("code", DEMO_COURSE_CODES)
    .order("code");
  if (!courses?.length)
    throw new Error("demo courses are missing; run the scaffolding migration first");

  const { data: offerings } = await admin
    .from("course_offerings")
    .select("id, course_id, term_id, attendance_threshold_rate, per_credit_amount");

  const offeringFor = (courseId: string, termId: string) =>
    (offerings ?? []).find((o: any) => o.course_id === courseId && o.term_id === termId);

  const demoPassword = generateDemoPassword();

  // ---- staff accounts ----
  const staffIds: Record<string, string> = {};
  for (const s of STAFF_ACCOUNTS) {
    const id = await ensureUser(admin, `${s.key}@${DEMO_DOMAIN}`, s.ar, s.en, demoPassword);
    staffIds[s.key] = id;
    await admin.from("profiles").update({ full_name_ar: s.ar, full_name_en: s.en }).eq("id", id);
    // the signup trigger grants 'student'; demo staff should not carry it
    await admin.from("user_roles").delete().eq("user_id", id).eq("role", "student");
    for (const role of s.roles) {
      await admin.from("user_roles").upsert({ user_id: id, role }, { onConflict: "user_id,role" });
    }
  }

  // dean + department head are scoped to the computing faculty / systems program
  const csProgram = courses[0].program_id;
  const { data: prog } = await admin
    .from("programs")
    .select("faculty_id")
    .eq("id", csProgram)
    .maybeSingle();
  if (prog?.faculty_id) {
    await admin
      .from("user_roles")
      .update({ scope_faculty_id: prog.faculty_id })
      .eq("user_id", staffIds.dean)
      .eq("role", "dean");
  }
  await admin
    .from("user_roles")
    .update({ scope_program_id: csProgram })
    .eq("user_id", staffIds.depthead)
    .eq("role", "department_head");

  // ---- instructor assignments ----
  const teachers = [staffIds.teacher1, staffIds.teacher2];
  for (const [i, c] of courses.entries()) {
    const teacher = teachers[i % 2];
    for (const termId of [TERM_PAST, TERM_ACTIVE]) {
      await admin
        .from("course_instructors")
        .insert({ course_id: c.id, teacher_id: teacher, term_id: termId });
      const off = offeringFor(c.id, termId);
      if (off) {
        await admin.from("instructor_assignments").insert({
          offering_id: off.id,
          instructor_id: teacher,
          is_primary: true,
        });
      }
    }
  }

  // ---- students ----
  const rand = rng(20260803);
  const students: Array<{
    id: string;
    userId: string;
    nameEn: string;
    number: string;
    programId: string;
  }> = [];

  for (const [i, [nameAr, nameEn]] of STUDENT_NAMES.entries()) {
    const email = `student${String(i + 1).padStart(2, "0")}@${DEMO_DOMAIN}`;
    const userId = await ensureUser(admin, email, nameAr, nameEn, demoPassword);
    await admin
      .from("profiles")
      .update({ full_name_ar: nameAr, full_name_en: nameEn, locale: "ar" })
      .eq("id", userId);

    const programId = courses[i % courses.length].program_id;
    const number = `2026${String(1001 + i)}`;
    const { data: row, error } = await admin
      .from("students")
      .insert({
        user_id: userId,
        student_number: number,
        program_id: programId,
        admission_status: "final_accept",
        nationality: "Syrian",
        academic_stage: i % 3 === 0 ? "year_1" : i % 3 === 1 ? "year_2" : "year_3",
        enrolled_at: "2025-09-01",
      })
      .select("id")
      .single();
    if (error) throw error;

    students.push({ id: row.id, userId, nameEn, number, programId });

    await admin.from("admissions").insert({
      student_id: row.id,
      status: "final_accept",
      decision_date: "2025-08-15T00:00:00Z",
      notes: "Admitted on merit (demo record).",
    });
  }

  // ---- enrollments: past term (graded + released) and active term ----
  const activeEnrollments: Array<{ studentId: string; courseId: string; credits: number }> = [];

  for (const [i, s] of students.entries()) {
    const past = [0, 1, 2].map((k) => courses[(i + k) % courses.length]);
    for (const c of past) {
      const total = Math.round((55 + rand() * 44) * 100) / 100;
      await admin.from("enrollments").insert({
        student_id: s.id,
        course_id: c.id,
        term_id: TERM_PAST,
        grade: total,
        grade_letter: letterForGrade(total),
        computed_total: total,
        computed_at: "2026-01-20T00:00:00Z",
        final_released: true,
      });
    }

    const current = [3, 4, 5, 6].map((k) => courses[(i + k) % courses.length]);
    for (const c of current) {
      const released = rand() > 0.5;
      const total = Math.round((50 + rand() * 49) * 100) / 100;
      await admin.from("enrollments").insert({
        student_id: s.id,
        course_id: c.id,
        term_id: TERM_ACTIVE,
        grade: released ? total : null,
        grade_letter: released ? letterForGrade(total) : null,
        computed_total: released ? total : null,
        computed_at: released ? new Date().toISOString() : null,
        final_released: released,
      });
      activeEnrollments.push({ studentId: s.id, courseId: c.id, credits: c.credits });
    }
  }

  // keep offering counters honest
  for (const c of courses) {
    const off = offeringFor(c.id, TERM_ACTIVE);
    if (!off) continue;
    const enrolled = activeEnrollments.filter((e) => e.courseId === c.id).length;
    await admin.from("course_offerings").update({ enrolled_count: enrolled }).eq("id", off.id);
  }

  // ---- class sessions + attendance for the active term ----
  for (const [ci, c] of courses.entries()) {
    const off = offeringFor(c.id, TERM_ACTIVE);
    if (!off) continue;
    const roster = activeEnrollments.filter((e) => e.courseId === c.id).map((e) => e.studentId);
    if (!roster.length) continue;

    const sessionIds: string[] = [];
    for (let w = 0; w < 10; w++) {
      const date = new Date(Date.UTC(2026, 1, 3 + w * 7 + (ci % 3)));
      const { data: session, error } = await admin
        .from("class_sessions")
        .insert({
          offering_id: off.id,
          course_id: c.id,
          room_id: ROOMS[ci % ROOMS.length],
          instructor_id: teachers[ci % 2],
          scheduled_date: date.toISOString().slice(0, 10),
          start_time: "09:00:00",
          end_time: "10:30:00",
          session_type: "lecture",
          is_cancelled: false,
        })
        .select("id")
        .single();
      if (error) throw error;
      sessionIds.push(session.id);
    }

    for (const [si, studentId] of roster.entries()) {
      // two students per course are deliberately pushed past the absence threshold
      const chronic = si < 2;
      let attended = 0,
        absences = 0,
        late = 0,
        excused = 0;
      const rows: any[] = [];
      for (const sessionId of sessionIds) {
        const roll = rand();
        let status: string;
        if (chronic) status = roll < 0.45 ? "absent" : roll < 0.6 ? "late" : "present";
        else
          status =
            roll < 0.06 ? "absent" : roll < 0.12 ? "late" : roll < 0.15 ? "excused" : "present";

        if (status === "present") attended++;
        else if (status === "late") {
          attended++;
          late++;
        } else if (status === "excused") excused++;
        else absences++;

        rows.push({
          session_id: sessionId,
          student_id: studentId,
          status,
          marked_by: teachers[ci % 2],
          marked_at: new Date().toISOString(),
        });
      }
      await admin.from("attendance_records").insert(rows);

      const total = sessionIds.length;
      const rate = Math.round((absences / total) * 10000) / 10000;
      await admin.from("course_attendance_summary").insert({
        offering_id: off.id,
        course_id: c.id,
        student_id: studentId,
        total_sessions: total,
        attended,
        absences,
        late_count: late,
        excused_count: excused,
        absence_rate: rate,
        meets_threshold: rate <= Number(off.attendance_threshold_rate ?? 0.25),
        computed_at: new Date().toISOString(),
      });
    }
  }

  // ---- invoices, payments, receipts, balances ----
  const PER_CREDIT = 75000;
  const FLAT = [
    { category: "registration", ar: "رسوم التسجيل", en: "Registration fee", amount: 150000 },
    { category: "technology", ar: "رسوم تقنية", en: "Technology fee", amount: 100000 },
    { category: "library", ar: "رسوم المكتبة", en: "Library fee", amount: 50000 },
  ];

  for (const [i, s] of students.entries()) {
    const mine = activeEnrollments.filter((e) => e.studentId === s.id);
    const credits = mine.reduce((a, e) => a + e.credits, 0);
    const tuition = credits * PER_CREDIT;
    const flatTotal = FLAT.reduce((a, f) => a + f.amount, 0);
    const subtotal = tuition + flatTotal;
    // every fifth student carries a scholarship waiver
    const discount = i % 5 === 0 ? Math.round(tuition * 0.25) : 0;
    const total = subtotal - discount;
    // payment pattern: paid in full / partially paid / nothing yet
    const mode = i % 3;
    const paid = mode === 0 ? total : mode === 1 ? Math.round(total * 0.4) : 0;

    const { data: inv, error: invErr } = await admin
      .from("invoices")
      .insert({
        invoice_number: `INV-2026-${String(1000 + i)}`,
        student_id: s.id,
        term_id: TERM_ACTIVE,
        status: paid >= total ? "paid" : paid > 0 ? "partial" : "issued",
        currency: "SYP",
        subtotal_amount: subtotal,
        discount_amount: discount,
        total_amount: total,
        paid_amount: paid,
        issued_at: "2026-02-01T00:00:00Z",
        due_at: "2026-03-01T00:00:00Z",
      })
      .select("id")
      .single();
    if (invErr) throw invErr;

    const lines: any[] = mine.map((e) => {
      const course = courses.find((c: any) => c.id === e.courseId);
      return {
        invoice_id: inv.id,
        category: "tuition",
        description_ar: `رسوم مقرر ${course?.code ?? ""}`,
        description_en: `Tuition — ${course?.code ?? ""}`,
        course_id: e.courseId,
        credit_hours: e.credits,
        quantity: e.credits,
        unit_amount: PER_CREDIT,
        amount: e.credits * PER_CREDIT,
        is_credit: false,
      };
    });
    for (const f of FLAT) {
      lines.push({
        invoice_id: inv.id,
        category: f.category,
        description_ar: f.ar,
        description_en: f.en,
        quantity: 1,
        unit_amount: f.amount,
        amount: f.amount,
        is_credit: false,
      });
    }
    if (discount > 0) {
      lines.push({
        invoice_id: inv.id,
        category: "scholarship",
        description_ar: "منحة تفوق (25%)",
        description_en: "Merit scholarship (25%)",
        quantity: 1,
        unit_amount: discount,
        amount: discount,
        is_credit: true,
      });
    }
    await admin.from("invoice_line_items").insert(lines);

    if (paid > 0) {
      const { data: pay, error: payErr } = await admin
        .from("payment_records")
        .insert({
          invoice_id: inv.id,
          student_id: s.id,
          amount: paid,
          currency: "SYP",
          payment_method: i % 2 === 0 ? "syriatel_cash" : "bank_transfer",
          status: "confirmed",
          provider_transaction_id: `DEMO-TXN-${String(2000 + i)}`,
          payment_date: "2026-02-10T00:00:00Z",
          confirmed_at: "2026-02-10T00:00:00Z",
          confirmed_by: staffIds.registrar,
        })
        .select("id")
        .single();
      if (payErr) throw payErr;

      await admin.from("receipts").insert({
        receipt_number: `RCP-2026-${String(3000 + i)}`,
        payment_record_id: pay.id,
        student_id: s.id,
        amount: paid,
        currency: "SYP",
        balance_after: total - paid,
      });
    }

    await admin.from("student_balances").insert({
      student_id: s.id,
      currency: "SYP",
      outstanding_balance: total - paid,
      paid_amount: paid,
      credit_amount: 0,
    });
  }

  // ---- requests parked across the approval chain ----
  const { data: stageDefs } = await admin
    .from("request_stage_definitions")
    .select("request_type, stage_key, position, sla_days, approver_role")
    .order("position");

  const firstStage = (type: string) =>
    (stageDefs ?? []).find((d: any) => d.request_type === type && d.position === 1);

  const approverFor = (role: string) =>
    role === "teacher"
      ? staffIds.teacher1
      : role === "dean"
        ? staffIds.dean
        : role === "registrar" || role === "staff"
          ? staffIds.registrar
          : null;

  const REQUESTS: Array<{
    type: string;
    title: string;
    desc: string;
    stageKey: string;
    status: string;
    daysAgo: number;
  }> = [
    {
      type: "document",
      title: "Transcript request",
      desc: "Official transcript for a scholarship application.",
      stageKey: "registrar_review",
      status: "open",
      daysAgo: 1,
    },
    {
      type: "document",
      title: "Enrolment certificate",
      desc: "Certificate confirming current enrolment.",
      stageKey: "fulfilment",
      status: "in_review",
      daysAgo: 6,
    },
    {
      type: "document",
      title: "Grade statement",
      desc: "Detailed grade statement for the past term.",
      stageKey: "collection",
      status: "in_review",
      daysAgo: 12,
    },
    {
      type: "grade_objection",
      title: "Objection — CS201 final grade",
      desc: "Requesting a review of the final exam marking.",
      stageKey: "teacher_review",
      status: "open",
      daysAgo: 9,
    },
    {
      type: "grade_objection",
      title: "Objection — CS102 coursework",
      desc: "Coursework mark appears to omit one assignment.",
      stageKey: "registrar_review",
      status: "in_review",
      daysAgo: 3,
    },
    {
      type: "scholarship",
      title: "Merit scholarship application",
      desc: "Applying for the merit scholarship for Spring 2026.",
      stageKey: "dean_review",
      status: "in_review",
      daysAgo: 4,
    },
    {
      type: "scholarship",
      title: "Financial hardship support",
      desc: "Requesting partial tuition support.",
      stageKey: "registrar_review",
      status: "open",
      daysAgo: 8,
    },
    {
      type: "grievance",
      title: "Classroom accessibility",
      desc: "Lab L201 is difficult to access.",
      stageKey: "registrar_review",
      status: "open",
      daysAgo: 2,
    },
  ];

  for (const [i, r] of REQUESTS.entries()) {
    const s = students[i % students.length];
    const chain = (stageDefs ?? []).filter((d: any) => d.request_type === r.type);
    const target = chain.find((d: any) => d.stage_key === r.stageKey) ?? firstStage(r.type);
    if (!target) continue;

    const created = new Date(Date.now() - r.daysAgo * 86400000);
    const due = new Date(created.getTime() + (target.sla_days ?? 3) * 86400000);

    const { data: req, error: reqErr } = await admin
      .from("requests")
      .insert({
        requester_id: s.userId,
        student_id: s.id,
        type: r.type,
        status: r.status,
        current_stage: target.stage_key,
        title: r.title,
        description: r.desc,
        assigned_to: approverFor(target.approver_role),
        due_at: due.toISOString(),
        created_at: created.toISOString(),
      })
      .select("id")
      .single();
    if (reqErr) throw reqErr;

    // walk the history up to the current stage so timelines are populated
    const history: any[] = [
      {
        request_id: req.id,
        stage: chain[0].stage_key,
        actor_id: s.userId,
        action: "submitted",
        note: "Request submitted by the student.",
        from_stage: null,
        to_stage: chain[0].stage_key,
        decision: null,
        created_at: created.toISOString(),
      },
    ];
    for (let k = 0; k < chain.length; k++) {
      if (chain[k].stage_key === target.stage_key) break;
      history.push({
        request_id: req.id,
        stage: chain[k].stage_key,
        actor_id: approverFor(chain[k].approver_role),
        action: "approved",
        note: "Approved and forwarded to the next stage (demo record).",
        from_stage: chain[k].stage_key,
        to_stage: chain[k + 1]?.stage_key ?? null,
        decision: "approve",
        created_at: new Date(created.getTime() + (k + 1) * 43200000).toISOString(),
      });
    }
    await admin.from("request_history").insert(history);
  }

  return {
    seeded: true,
    students: students.length,
    staff: STAFF_ACCOUNTS.length,
    courses: courses.length,
    requests: REQUESTS.length,
    password: demoPassword,
    domain: DEMO_DOMAIN,
  };
}
