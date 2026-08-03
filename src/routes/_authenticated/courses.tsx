import { createFileRoute, Outlet } from "@tanstack/react-router";
import { RouteError, RouteNotFound } from "@/components/common/RouteError";

export const Route = createFileRoute("/_authenticated/courses")({
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  component: () => <Outlet />,
});
