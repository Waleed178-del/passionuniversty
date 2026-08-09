import { QueryCache, QueryClient, MutationCache } from "@tanstack/react-query";

import { handlePossibleStepUp } from "./lib/session-step-up";
import { createRouter } from "@tanstack/react-router";
import { routeTree } from "./routeTree.gen";

export const getRouter = () => {
  // Perf: sensible defaults so heavy lists don't refetch on window focus,
  // and reference data stays cached across route changes.
  // A privileged session that moved networks is refused with a step-up demand;
  // surfacing it once here means every screen gets the TOTP prompt for free.
  const queryCache = new QueryCache({ onError: (error) => handlePossibleStepUp(error) });
  const mutationCache = new MutationCache({ onError: (error) => handlePossibleStepUp(error) });

  const queryClient = new QueryClient({
    queryCache,
    mutationCache,
    defaultOptions: {
      queries: {
        staleTime: 60 * 1000, // 1 minute default
        gcTime: 10 * 60 * 1000, // 10 minutes
        refetchOnWindowFocus: false,
        refetchOnReconnect: "always",
        retry: 1,
      },
      mutations: { retry: 0 },
    },
  });

  const router = createRouter({
    routeTree,
    context: { queryClient },
    scrollRestoration: true,
    defaultPreloadStaleTime: 0,
  });

  return router;
};
