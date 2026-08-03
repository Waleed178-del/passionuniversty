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

export type InvoiceLineInputValue = z.infer<typeof InvoiceLineInput>;
export type CreateInvoiceInputValue = z.infer<typeof CreateInvoiceInput>;
export type RecordPaymentInputValue = z.infer<typeof RecordPaymentInput>;
