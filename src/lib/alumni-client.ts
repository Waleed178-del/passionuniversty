/** Client-safe alumni helpers. The browser must never import alumni.server.ts. */
export const ALUMNI_OFFICER_ROLE_NAMES = [
  "super_admin",
  "admin",
  "registrar",
  "student_affairs",
] as const;

/**
 * Outreach approval is a supervisory act: an officer requests contact, one of
 * these roles approves it, and never the same person for both.
 */
export const OUTREACH_APPROVER_ROLE_NAMES = ["super_admin", "admin", "registrar"] as const;
