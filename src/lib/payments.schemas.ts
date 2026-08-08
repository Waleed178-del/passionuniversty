/** Validation schemas for the ShamCash payment server functions. */
import { z } from "zod";

export const StartCheckoutInput = z.object({
  invoiceId: z.string().uuid(),
  amount: z.coerce.number().positive().max(1_000_000_000),
  /** Client-generated UUID v4 that makes a repeated "Pay" click a no-op. */
  idempotencyKey: z.string().uuid(),
});

export const AttemptIdInput = z.object({ attemptId: z.string().uuid() });

export const InvoiceAttemptsInput = z.object({ invoiceId: z.string().uuid() });

export const SimulateCallbackInput = z.object({
  attemptId: z.string().uuid(),
  outcome: z.enum(["succeeded", "failed", "expired", "cancelled"]),
});

export type StartCheckoutInputValue = z.infer<typeof StartCheckoutInput>;
export type SimulateCallbackInputValue = z.infer<typeof SimulateCallbackInput>;
