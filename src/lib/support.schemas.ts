/** Validation contracts for the support-ticket module (client and server share these). */
import { z } from "zod";

export const TICKET_CATEGORIES = ["technical", "academic", "financial", "other"] as const;
export const TICKET_PRIORITIES = ["low", "normal", "high", "urgent"] as const;
export const TICKET_STATUSES = [
  "open",
  "awaiting_student",
  "answered",
  "resolved",
  "closed",
] as const;

export type TicketCategory = (typeof TICKET_CATEGORIES)[number];
export type TicketPriority = (typeof TICKET_PRIORITIES)[number];
export type TicketStatus = (typeof TICKET_STATUSES)[number];

export const CreateTicketInput = z.object({
  subject: z.string().trim().min(4).max(200),
  category: z.enum(TICKET_CATEGORIES).default("other"),
  priority: z.enum(TICKET_PRIORITIES).default("normal"),
  body: z.string().trim().min(4).max(4000),
  /** Client-generated so a double submit cannot open two identical tickets. */
  idempotencyKey: z.string().min(8).max(64).optional(),
});
export type CreateTicketValue = z.infer<typeof CreateTicketInput>;

export const ListTicketsInput = z.object({
  scope: z.enum(["mine", "queue"]).default("mine"),
  status: z.enum([...TICKET_STATUSES, "all"]).default("all"),
  page: z.number().int().min(1).max(500).default(1),
  pageSize: z.number().int().min(5).max(50).default(20),
});
export type ListTicketsValue = z.infer<typeof ListTicketsInput>;

export const TicketThreadInput = z.object({ ticketId: z.string().uuid() });
export type TicketThreadValue = z.infer<typeof TicketThreadInput>;

export const ReplyTicketInput = z.object({
  ticketId: z.string().uuid(),
  body: z.string().trim().min(1).max(4000),
  internalNote: z.boolean().default(false),
});
export type ReplyTicketValue = z.infer<typeof ReplyTicketInput>;

export const UpdateTicketInput = z.object({
  ticketId: z.string().uuid(),
  status: z.enum(TICKET_STATUSES).optional(),
  priority: z.enum(TICKET_PRIORITIES).optional(),
  assigneeId: z.string().uuid().nullable().optional(),
});
export type UpdateTicketValue = z.infer<typeof UpdateTicketInput>;
