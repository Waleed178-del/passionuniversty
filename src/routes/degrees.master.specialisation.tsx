import { createFileRoute, redirect } from "@tanstack/react-router";
import { RouteError, RouteNotFound } from "@/components/common/RouteError";

// The standalone "specialisation master" track was folded into the
// qualifying-and-specialisation master. Kept as a permanent redirect so old
// links and bookmarks keep working.
export const Route = createFileRoute("/degrees/master/specialisation")({
  beforeLoad: () => {
    throw redirect({ to: "/degrees/master/qualifying" });
  },
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  component: () => null,
});
