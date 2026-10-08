/**
 * Runtime input contracts for the admissions workflow helpers.
 *
 * The server functions already validate their transport payloads, but the
 * helpers in `admissions-workflow.server.ts` are also called from tests, other
 * server modules and future jobs. Validating at the helper boundary means a
 * `string | null` can never slip into a database call: it is refused here with a
 * stable, structured code instead.
 *
 * Every failure throws `WorkflowInputError`, whose `message` is the client-safe
 * `ErrorCode.INVALID_INPUT` and whose `issues` carry machine-readable detail
 * (`{ helper, path, code }`) for logs and the audit trail.
 */
import { z } from "zod";
import { ErrorCode } from "@/lib/server-errors";

export interface WorkflowInputIssue {
  /** Helper that refused the input, e.g. `bookSlot`. */
  helper: string;
  /** Dotted field path, `""` for the whole payload. */
  path: string;
  /** Stable reason code, e.g. `required`, `invalid_uuid`, `invalid_enum`. */
  code: string;
}

/** Thrown for any invalid helper input. Message stays client-safe. */
export class WorkflowInputError extends Error {
  readonly code = ErrorCode.INVALID_INPUT;
  readonly issues: WorkflowInputIssue[];

  constructor(issues: WorkflowInputIssue[]) {
    super(ErrorCode.INVALID_INPUT);
    this.name = "WorkflowInputError";
    this.issues = issues;
  }
}

/** Maps a Zod issue onto our stable code vocabulary. */
function issueCode(issue: z.ZodIssue): string {
  const received = (issue as { received?: unknown }).received;
  if (received === "null" || received === "undefined" || received == null) {
    if (issue.code === "invalid_type") return "required";
  }
  switch (issue.code) {
    case "invalid_type":
      return "invalid_type";
    case "invalid_enum_value":
    case "invalid_literal":
      return "invalid_enum";
    case "invalid_string":
      return (issue as { validation?: unknown }).validation === "uuid"
        ? "invalid_uuid"
        : "invalid_format";
    case "too_small":
      return "too_small";
    case "too_big":
      return "too_big";
    default:
      return "invalid_input";
  }
}

/**
 * Parses `input` or throws `WorkflowInputError`. `helper` names the caller so a
 * refusal is traceable to one workflow step.
 */
export function parseWorkflowInput<T extends z.ZodTypeAny>(
  helper: string,
  schema: T,
  input: unknown,
): z.infer<T> {
  const parsed = schema.safeParse(input);
  if (parsed.success) return parsed.data as z.infer<T>;
  const issues = parsed.error.issues.map((issue) => ({
    helper,
    path: issue.path.join("."),
    code: issueCode(issue),
  }));
  throw new WorkflowInputError(issues);
}

/** A required, non-null identifier. Rejects null, undefined, "" and non-uuids. */
export const RequiredId = z.string().uuid();

/** Optional free text that may legitimately be absent, never `undefined` sneaking in as text. */
const OptionalText = (max: number) =>
  z
    .string()
    .max(max)
    .nullish()
    .transform((v) => v ?? null);

export const SlotIdSchema = RequiredId;
export const InterviewIdSchema = RequiredId;

export const CreateSlotsSchema = z.object({
  slots: z
    .array(
      z.object({
        starts_at: z.string().min(4),
        ends_at: z.string().min(4),
        mode: z.enum(["in_person", "online"]),
        location_or_url: OptionalText(500),
      }),
    )
    .min(1)
    .max(50),
  interviewerId: RequiredId.nullish().transform((v) => v ?? null),
});

export const CompleteInterviewSchema = z.object({
  interviewId: RequiredId,
  notes: OptionalText(4000),
  result: z.enum(["pass", "fail", "inconclusive"]),
});

export const DecideSchema = z.object({
  admissionId: RequiredId,
  decision: z.enum(["admit", "reject", "conditional"]),
  conditions: OptionalText(2000),
  reason: OptionalText(2000),
});

export const OfferResponseSchema = z.object({
  admissionId: RequiredId,
  response: z.enum(["accepted", "declined"]),
});
