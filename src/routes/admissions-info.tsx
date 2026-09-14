import { createFileRoute, redirect } from "@tanstack/react-router";
import { RouteError, RouteNotFound } from "@/components/common/RouteError";

// Renamed to /admission-policy. Kept as a permanent redirect so existing links
// and printed material do not break.
export const Route = createFileRoute("/admissions-info")({
  beforeLoad: () => {
    throw redirect({ to: "/admission-policy" });
  },
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  component: () => null,
});
