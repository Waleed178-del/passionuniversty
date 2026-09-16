import { createFileRoute, redirect } from "@tanstack/react-router";
import { RouteError, RouteNotFound } from "@/components/common/RouteError";

// Staff college management moved to /admin/faculties so the public catalogue
// can own the clean address. Old bookmarks keep working.
export const Route = createFileRoute("/_authenticated/faculties")({
  beforeLoad: () => {
    throw redirect({ to: "/admin/faculties" });
  },
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  component: () => null,
});
