import { createFileRoute } from "@tanstack/react-router";

/**
 * Same-origin endpoint for the in-project assistant (retrieval + streaming
 * answers). All logic lives in the Worker; the browser never sees model keys.
 */
export const Route = createFileRoute("/api/rag/$")({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const { handleRagRequest } = await import("@/lib/rag-engine.server");
        return handleRagRequest(request, params._splat ?? "");
      },
      POST: async ({ request, params }) => {
        const { handleRagRequest } = await import("@/lib/rag-engine.server");
        return handleRagRequest(request, params._splat ?? "");
      },
      DELETE: async ({ request, params }) => {
        const { handleRagRequest } = await import("@/lib/rag-engine.server");
        return handleRagRequest(request, params._splat ?? "");
      },
    },
  },
});
