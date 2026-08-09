import { createFileRoute } from "@tanstack/react-router";

/**
 * Same-origin gateway for the external RAG service. Every assistant call in the
 * app goes through here; the service URL and token stay on the server.
 */
export const Route = createFileRoute("/api/rag/$")({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const { proxyRagRequest } = await import("@/lib/rag-proxy.server");
        return proxyRagRequest(request, params._splat ?? "");
      },
      POST: async ({ request, params }) => {
        const { proxyRagRequest } = await import("@/lib/rag-proxy.server");
        return proxyRagRequest(request, params._splat ?? "");
      },
      DELETE: async ({ request, params }) => {
        const { proxyRagRequest } = await import("@/lib/rag-proxy.server");
        return proxyRagRequest(request, params._splat ?? "");
      },
    },
  },
});
