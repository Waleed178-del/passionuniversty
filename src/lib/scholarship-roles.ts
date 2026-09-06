/**
 * Client-safe copy of the scholarship role lists.
 *
 * The browser must never import `scholarships.server.ts`; screens only need the
 * role names to decide whether to show the tab. The server re-checks anyway.
 */
export const SCHOLARSHIP_FINANCE_ROLES = ["super_admin", "admin", "staff"] as const;
export const SCHOLARSHIP_OFFICER_ROLES = [
  ...SCHOLARSHIP_FINANCE_ROLES,
  "registrar",
  "student_affairs",
] as const;
