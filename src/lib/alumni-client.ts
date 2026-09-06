/** Client-safe alumni helpers. The browser must never import alumni.server.ts. */
export const ALUMNI_OFFICER_ROLE_NAMES = [
  "super_admin",
  "admin",
  "registrar",
  "student_affairs",
] as const;
