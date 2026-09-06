/** Client-safe library helpers. The browser must never import library.server.ts. */
import { isOverdue } from "@/lib/library.schemas";

export const LIBRARY_STAFF_ROLE_NAMES = [
  "super_admin",
  "admin",
  "registrar",
  "staff",
] as const;

export const isOverdueDate = (dueOn: string | null | undefined): boolean =>
  Boolean(dueOn) && isOverdue(dueOn as string);
