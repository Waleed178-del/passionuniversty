import { createFileRoute, redirect } from "@tanstack/react-router";
import { RouteError, RouteNotFound } from "@/components/common/RouteError";

// Staff programme management moved to /admin/programs so the public catalogue
// can own the clean address. Old bookmarks keep working.
export const Route = createFileRoute("/_authenticated/programs")({
  beforeLoad: () => {
    throw redirect({ to: "/admin/programs" });
  },
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  component: () => null,
});
