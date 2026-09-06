/**
 * Campus-wide broadcast approval chain (teacher tools).
 *
 * A teacher may ASK for an institution-wide announcement and may not release
 * one — not even their own. These are source-level guards: the runtime path
 * needs a database, but the wiring that makes the chain a chain (separate
 * proposer roles, initiator attribution, no self-approval) is checkable here and
 * is exactly what a careless refactor would drop.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { BroadcastAllPayload, MPA_ACTIONS, canDecide, describeAction } from "@/lib/mpa.schemas";

const engine = readFileSync("src/lib/mpa.server.ts", "utf8");
const announcements = readFileSync("src/lib/announcements.server.ts", "utf8");

describe("broadcast approval contract", () => {
  it("registers the action", () => {
    expect(MPA_ACTIONS).toContain("announcement.broadcast_all");
    expect(describeAction("announcement.broadcast_all")).toBe("Campus-wide broadcast");
  });

  it("carries the whole draft but never an author field", () => {
    const parsed = BroadcastAllPayload.safeParse({
      titleAr: "عنوان",
      titleEn: "Title",
      bodyAr: "نص",
      bodyEn: "Body",
      replyAllowed: true,
    });
    expect(parsed.success).toBe(true);
    expect(Object.keys(BroadcastAllPayload.shape)).not.toContain("authorId");
  });

  it("rejects a draft that is too thin to publish", () => {
    expect(
      BroadcastAllPayload.safeParse({
        titleAr: "أ",
        titleEn: "T",
        bodyAr: "",
        bodyEn: "",
      }).success,
    ).toBe(false);
  });
});

describe("proposer and approver are different people", () => {
  it("lists teaching roles as proposers only", () => {
    const block = engine.slice(engine.indexOf('"announcement.broadcast_all": {'));
    expect(block).toMatch(/proposerRoles:\s*\[[^\]]*"teacher"[^\]]*"trainer"/);
    // Teaching roles must NOT appear in the approver list on the line above.
    const approvers = block.slice(0, block.indexOf("proposerRoles"));
    expect(approvers).not.toContain('"teacher"');
    expect(approvers).not.toContain('"trainer"');
    expect(approvers).toContain('"registrar"');
  });

  it("checks the propose side with the propose mode", () => {
    expect(engine).toContain('assertActionRole(userId, actionKey, "propose")');
    expect(engine).toMatch(/mode:\s*"propose"\s*\|\s*"approve"/);
  });

  it("still refuses self-approval", () => {
    const row = {
      status: "pending" as const,
      expires_at: new Date(Date.now() + 60_000).toISOString(),
      initiator_id: "u1",
    };
    expect(canDecide(row, "u1")).toBe(false);
    expect(canDecide(row, "u2")).toBe(true);
  });
});

describe("execution attributes the broadcast to the requester", () => {
  it("passes the initiator into the executor", () => {
    expect(engine).toContain("request.initiator_id,");
    expect(engine).toMatch(/author_id:\s*initiatorId/);
  });

  it("fans out through the shared announcement path", () => {
    expect(engine).toContain('await import("@/lib/announcements.server")');
    expect(engine).toContain("fanOutAnnouncement");
  });
});

describe("the teacher-facing save path", () => {
  it("routes a non-admin campus-wide draft to approval instead of refusing", () => {
    expect(announcements).toContain("requestBroadcastApproval");
    expect(announcements).toMatch(
      /if \(input\.audience === "all_students" && !input\.id\)/,
    );
    expect(announcements).toContain("announcements.broadcast_requested");
  });

  it("marks the pending result so the UI never claims it was sent", () => {
    expect(announcements).toContain("pending: true as const");
    expect(announcements).toContain("pending: false as const");
  });
});

describe("a proposer can follow their own pending broadcast", () => {
  const queue = readFileSync("src/components/admin/ApprovalQueue.tsx", "utf8");
  const page = readFileSync("src/routes/_authenticated/announcements.tsx", "utf8");

  it("embeds the queue on the announcements page, scoped to broadcasts", () => {
    expect(page).toContain('actionKeys={["announcement.broadcast_all"]}');
    expect(page).toContain("hideWhenEmpty");
  });

  it("keeps the queue filterable rather than duplicated", () => {
    expect(queue).toContain("actionKeys?: readonly string[]");
    expect(queue).toMatch(/actionKeys\s*\?\s*all\.filter/);
  });

  it("lets the proposer withdraw but never decide their own row", () => {
    expect(queue).toContain("cancel.mutate(row.id)");
    expect(queue).toContain('const mine = row.initiator_id === user?.id');
  });
});
