import { createFileRoute, Outlet } from "@tanstack/react-router";
import { RouteError, RouteNotFound } from "@/components/common/RouteError";

// Layout route: /programs-info became a parent when the $programId detail
// route was added. The page body lives in programs-info.index.tsx — a parent
// that renders its old body instead of <Outlet /> would swallow the child.
export const Route = createFileRoute("/programs-info")({
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  component: () => <Outlet />,
});
