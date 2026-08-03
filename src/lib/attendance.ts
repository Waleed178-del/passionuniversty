/** Client-side attendance presentation helpers. */
import type { AttendanceStatus } from "@/lib/attendance-calc";

export function attendanceStatusVariant(
  status: string,
): "default" | "secondary" | "destructive" | "outline" {
  if (status === "present") return "default";
  if (status === "late") return "secondary";
  if (status === "absent") return "destructive";
  return "outline";
}

/** Tailwind class for an attendance rate, using semantic tokens only. */
export function rateToneClass(rate: number, atRisk: boolean) {
  if (atRisk) return "text-destructive";
  if (rate >= 90) return "text-foreground";
  return "text-muted-foreground";
}

export function formatRate(rate: number) {
  return `${rate.toFixed(1)}%`;
}

export const ROLL_CALL_STATUSES: AttendanceStatus[] = ["present", "late", "absent", "excused"];
