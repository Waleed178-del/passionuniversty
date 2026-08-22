/** Validation schemas shared by the fees server functions. */
import { z } from "zod";

export const InvoiceLineInput = z.object({
  feeItemId: z.string().uuid().nullish(),
  description: z.string().trim().min(1).max(300),
  quantity: z.coerce.number().positive().max(9999).default(1),
  unitAmount: z.coerce.number().min(0).max(1_000_000_000),
});

export const CreateInvoiceInput = z.object({
  studentId: z.string().uuid(),
  termId: z.string().uuid().nullish(),
  dueAt: z.string().min(4).nullish(),
  currency: z.string().trim().min(2).max(8).default("SYP"),
  discountAmount: z.coerce.number().min(0).default(0),
  notes: z.string().trim().max(1000).nullish(),
  lines: z.array(InvoiceLineInput).min(1).max(50),
});

export const InvoiceIdInput = z.object({ invoiceId: z.string().uuid() });

export const RecordPaymentInput = z.object({
  invoiceId: z.string().uuid(),
  amount: z.coerce.number().positive().max(1_000_000_000),
  paymentMethod: z.enum(["cash", "bank_transfer", "cheque", "card", "other"]),
  paymentDate: z.string().min(4).nullish(),
  reference: z.string().trim().max(200).nullish(),
});

export const StudentFeesInput = z.object({ studentId: z.string().uuid() });

/* ------------------------- On-site payments ------------------------- */

/** Student declares "I paid on site"; always starts life as a pending claim. */
export const OnsiteDeclareInput = z.object({
  invoiceId: z.string().uuid(),
  amount: z.coerce.number().positive().max(1_000_000_000),
  method: z.enum(["cash", "bank_transfer"]),
  reference: z.string().trim().max(200).nullish(),
});

export const OnsitePaymentIdInput = z.object({ paymentId: z.string().uuid() });

/**
 * Finance confirms a pending claim. `confirmedAmount` is required: the staff
 * member re-states what they actually verified receiving, which may differ
 * from the student's declared figure.
 */
export const OnsiteConfirmInput = z.object({
  paymentId: z.string().uuid(),
  confirmedAmount: z.coerce.number().positive().max(1_000_000_000),
  note: z.string().trim().max(500).nullish(),
});

export const OnsiteRejectInput = z.object({
  paymentId: z.string().uuid(),
  reason: z.string().trim().min(3).max(500),
});

export const OnsiteQueueInput = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(25),
  offset: z.coerce.number().int().min(0).default(0),
});

export type InvoiceLineInputValue = z.infer<typeof InvoiceLineInput>;
export type CreateInvoiceInputValue = z.infer<typeof CreateInvoiceInput>;
export type RecordPaymentInputValue = z.infer<typeof RecordPaymentInput>;
export type OnsiteDeclareInputValue = z.infer<typeof OnsiteDeclareInput>;
export type OnsiteConfirmInputValue = z.infer<typeof OnsiteConfirmInput>;
export type OnsiteRejectInputValue = z.infer<typeof OnsiteRejectInput>;
export type OnsiteQueueInputValue = z.infer<typeof OnsiteQueueInput>;
