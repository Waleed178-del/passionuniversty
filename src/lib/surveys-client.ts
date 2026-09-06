/** Client-safe survey helpers. The browser must never import surveys.server.ts. */
export const SURVEY_OFFICER_ROLE_NAMES = [
  "super_admin",
  "admin",
  "registrar",
  "student_affairs",
  "dean",
] as const;

export const TEACHING_ROLE_NAMES = ["teacher", "trainer", "department_head", "dean"] as const;
