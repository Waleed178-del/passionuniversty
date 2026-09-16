import { createFileRoute, Outlet } from "@tanstack/react-router";
import { RouteError, RouteNotFound } from "@/components/common/RouteError";

/**
 * Layout for the phd tracks. The listing page itself lives in
 * `degrees.phd.index.tsx`; this shell only mounts the matched child so the
 * track pages are reachable instead of being shadowed by the listing.
 */
export const Route = createFileRoute("/degrees/phd")({
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  component: () => <Outlet />,
});
