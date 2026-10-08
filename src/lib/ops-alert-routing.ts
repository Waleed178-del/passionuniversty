/**
 * Where operations alerts go — pure logic, unit-testable.
 *
 * Approved decision (September 2026): alerts go to ONE dedicated static group
 * address, never to individuals and never to a list derived from job titles.
 * Deriving recipients from a title is fragile (empty field, renamed title,
 * leavers) and mailing a whole role is alert fatigue.
 *
 * Two hard rules follow from that:
 *  1. Nothing is sent until the group exists AND is confirmed to hold at least
 *     two named members with real individual addresses. A one-person group has
 *     no fallback; a zero-person group is a black hole.
 *  2. An unacknowledged group alert is a silent failure. If nobody acknowledges
 *     within four hours it escalates to one designated individual.
 *
 * Configuration lives in `ops_settings`:
 *   alert_group_address      "ops-alerts@piu-syr.education"
 *   alert_group_members      ["rania@…", "omar@…"]   (>= 2, maintained by IT/HR)
 *   alert_escalation_address "cto@piu-syr.education"
 */

/** `ops_settings` keys read by the router. */
export const ALERT_SETTING_KEYS = {
  groupAddress: "alert_group_address",
  groupMembers: "alert_group_members",
  escalationAddress: "alert_escalation_address",
} as const;

/** A group with fewer named members than this has no fallback. */
export const MIN_GROUP_MEMBERS = 2;

/** Unacknowledged for this long ⇒ escalate to the designated individual. */
export const ALERT_ACK_DEADLINE_MS = 4 * 60 * 60_000;

export interface AlertRoutingConfig {
  groupAddress?: string | null;
  groupMembers?: string[] | null;
  escalationAddress?: string | null;
}

export type AlertRouting =
  | {
      deliver: false;
      reason: "no_group_address" | "invalid_group_address" | "group_too_small";
      /** Operator-facing explanation, logged with the suppressed alert. */
      detail: string;
    }
  | {
      deliver: true;
      to: string;
      memberCount: number;
      escalationAddress: string | null;
    };

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function cleanEmail(raw: unknown): string | null {
  const value = typeof raw === "string" ? raw.trim().toLowerCase() : "";
  return EMAIL.test(value) ? value : null;
}

/** Decides whether an alert may be delivered, and to which single address. */
export function resolveAlertRouting(config: AlertRoutingConfig): AlertRouting {
  const raw = typeof config.groupAddress === "string" ? config.groupAddress.trim() : "";
  if (!raw) {
    return {
      deliver: false,
      reason: "no_group_address",
      detail: `ops_settings.${ALERT_SETTING_KEYS.groupAddress} is not set; alerts stay unsent by design`,
    };
  }
  const group = cleanEmail(raw);
  if (!group) {
    return {
      deliver: false,
      reason: "invalid_group_address",
      detail: `ops_settings.${ALERT_SETTING_KEYS.groupAddress} is not a valid email address`,
    };
  }
  const members = [
    ...new Set((config.groupMembers ?? []).map(cleanEmail).filter(Boolean)),
  ] as string[];
  if (members.length < MIN_GROUP_MEMBERS) {
    return {
      deliver: false,
      reason: "group_too_small",
      detail: `${group} lists ${members.length} confirmed member(s); at least ${MIN_GROUP_MEMBERS} named individuals are required before alerts are sent`,
    };
  }
  return {
    deliver: true,
    to: group,
    memberCount: members.length,
    escalationAddress: cleanEmail(config.escalationAddress),
  };
}

/**
 * Whether a fired alert is now overdue for escalation. Escalation happens once
 * per fire: a later fire resets `escalated_at` by moving `firedAt` past it.
 */
export function shouldEscalate(input: {
  firedAt: string | Date | null;
  acknowledgedAt?: string | Date | null;
  escalatedAt?: string | Date | null;
  now?: Date;
  deadlineMs?: number;
}): boolean {
  if (!input.firedAt) return false;
  const fired = new Date(input.firedAt).getTime();
  if (Number.isNaN(fired)) return false;
  const now = (input.now ?? new Date()).getTime();
  if (now - fired < (input.deadlineMs ?? ALERT_ACK_DEADLINE_MS)) return false;

  const acked = input.acknowledgedAt ? new Date(input.acknowledgedAt).getTime() : 0;
  if (acked >= fired) return false;
  const escalated = input.escalatedAt ? new Date(input.escalatedAt).getTime() : 0;
  return escalated < fired;
}
