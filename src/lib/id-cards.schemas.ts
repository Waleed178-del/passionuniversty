/** Validation contracts for student ID cards and bulk print jobs. */
import { z } from "zod";

export const IssueCardInput = z.object({
  studentId: z.string().uuid(),
  /** Validity in months from issue; the registry desk decides per intake. */
  validMonths: z.number().int().min(1).max(96).default(48),
});
export type IssueCardValue = z.infer<typeof IssueCardInput>;

export const RevokeCardInput = z.object({ cardId: z.string().uuid() });
export type RevokeCardValue = z.infer<typeof RevokeCardInput>;

export const ListCardsInput = z.object({
  search: z.string().trim().max(120).optional(),
  includeRevoked: z.boolean().default(false),
  page: z.number().int().min(1).max(500).default(1),
  pageSize: z.number().int().min(5).max(50).default(20),
});
export type ListCardsValue = z.infer<typeof ListCardsInput>;

export const CardPdfInput = z.object({ cardId: z.string().uuid() });
export type CardPdfValue = z.infer<typeof CardPdfInput>;

/** Bulk export is bounded: the edge runtime renders a batch per call. */
export const BULK_CARD_LIMIT = 200;

export const BulkCardsInput = z.object({
  cardIds: z.array(z.string().uuid()).min(1).max(BULK_CARD_LIMIT),
  idempotencyKey: z.string().min(8).max(64).optional(),
});
export type BulkCardsValue = z.infer<typeof BulkCardsInput>;
