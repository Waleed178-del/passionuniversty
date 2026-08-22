import { createStart, createMiddleware } from "@tanstack/react-start";

import { renderErrorPage } from "./lib/error-page";
import { correlationMiddleware } from "./lib/correlation";
import { attachSupabaseAuth } from "@/integrations/supabase/auth-attacher";

const errorMiddleware = createMiddleware().server(async ({ next }) => {
  try {
    return await next();
  } catch (error) {
    if (error != null && typeof error === "object" && "statusCode" in error) {
      throw error;
    }
    // One id per edge failure, logged with the error and shown on the error
    // page so a user report can be matched to this exact log line.
    const correlationId = crypto.randomUUID();
    console.error(`[correlation ${correlationId}]`, error);
    return new Response(renderErrorPage(correlationId), {
      status: 500,
      headers: { "content-type": "text/html; charset=utf-8" },
    });
  }
});

export const startInstance = createStart(() => ({
  functionMiddleware: [correlationMiddleware, attachSupabaseAuth],
  requestMiddleware: [errorMiddleware],
}));
