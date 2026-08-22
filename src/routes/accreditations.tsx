import { createFileRoute, redirect } from "@tanstack/react-router";
import { RouteError, RouteNotFound } from "@/components/common/RouteError";

// Merged into the About page as an anchored section (IA consolidation).
// Kept as a permanent redirect so existing links and bookmarks never die.
export const Route = createFileRoute("/accreditations")({
  beforeLoad: () => {
    throw redirect({ to: "/about", hash: "accreditations" });
  },
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  component: () => null,
});
