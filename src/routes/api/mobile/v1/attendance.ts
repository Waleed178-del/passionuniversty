import { createFileRoute } from "@tanstack/react-router";
import { withMobileRoute } from "@/lib/mobile-response.server";
import { domainCtx, myStudentId } from "@/lib/mobile-domain.server";

export const Route = createFileRoute("/api/mobile/v1/attendance")({
  server: {
    handlers: {
      GET: withMobileRoute(async ({ ctx }) => {
        const studentId = await myStudentId(ctx);
        const mod = await import("@/lib/attendance.server");
        return mod.studentAttendance(domainCtx(ctx) as never, studentId);
      }),
    },
  },
});
