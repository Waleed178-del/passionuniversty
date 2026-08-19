import { z } from "zod";

/** Client-safe contract for reporting a denied permission check. */
export const mediaDeniedSchema = z.object({
  kind: z.literal("media_denied"),
  operation: z.enum(["insert", "select", "update", "delete"]),
  bucket: z.string().min(1).max(64),
  path: z.string().min(1).max(512),
  reason: z.string().min(1).max(64),
});

export const realtimeDeniedSchema = z.object({
  kind: z.enum(["realtime_subscription_denied", "realtime_payload_dropped"]),
  channel: z.string().min(1).max(128),
  table: z.string().min(1).max(64),
  reason: z.string().min(1).max(64),
});

export const securityEventSchema = z.discriminatedUnion("kind", [
  mediaDeniedSchema,
  realtimeDeniedSchema.extend({ kind: z.literal("realtime_subscription_denied") }),
  realtimeDeniedSchema.extend({ kind: z.literal("realtime_payload_dropped") }),
]);

export type SecurityEvent = z.infer<typeof securityEventSchema>;
export type SecurityEventKind = SecurityEvent["kind"];
