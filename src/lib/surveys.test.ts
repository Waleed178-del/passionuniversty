import { describe, expect, it } from "vitest";
import {
  answerIsEmpty,
  averageRating,
  canShowResults,
  isOpen,
  SubmitSurveyInput,
  tally,
} from "@/lib/surveys.schemas";

describe("survey helpers", () => {
  it("treats an unpublished or closed questionnaire as shut", () => {
    const now = new Date("2026-05-10T12:00:00Z");
    expect(isOpen({ is_published: false }, now)).toBe(false);
    expect(isOpen({ is_published: true }, now)).toBe(true);
    expect(isOpen({ is_published: true, opens_at: "2026-06-01T00:00:00Z" }, now)).toBe(false);
    expect(isOpen({ is_published: true, closes_at: "2026-05-01T00:00:00Z" }, now)).toBe(false);
    expect(isOpen({ is_published: true, closes_at: "2026-05-20T00:00:00Z" }, now)).toBe(true);
  });

  it("never reveals results below three responses, whatever the setting", () => {
    expect(canShowResults(2, 1)).toBe(false);
    expect(canShowResults(3, 1)).toBe(true);
    expect(canShowResults(4, 5)).toBe(false);
    expect(canShowResults(5, 5)).toBe(true);
  });

  it("averages ratings to two decimals and copes with none", () => {
    expect(averageRating([])).toBeNull();
    expect(averageRating([5, 4, 4])).toBe(4.33);
  });

  it("counts choices", () => {
    expect(tally(["a", "b", "a"])).toEqual({ a: 2, b: 1 });
  });

  it("recognises an answer that says nothing", () => {
    expect(answerIsEmpty({ choices: [], textValue: "  " })).toBe(true);
    expect(answerIsEmpty({ rating: 3 })).toBe(false);
    expect(answerIsEmpty({ choices: ["yes"] })).toBe(false);
    expect(answerIsEmpty({ textValue: "good" })).toBe(false);
  });

  it("refuses a submission with no answers at all", () => {
    const invitationId = "11111111-1111-1111-1111-111111111111";
    expect(SubmitSurveyInput.safeParse({ invitationId, answers: [] }).success).toBe(false);
    expect(
      SubmitSurveyInput.safeParse({
        invitationId,
        answers: [{ questionId: invitationId, rating: 4 }],
      }).success,
    ).toBe(true);
    expect(
      SubmitSurveyInput.safeParse({
        invitationId,
        answers: [{ questionId: invitationId, rating: 9 }],
      }).success,
    ).toBe(false);
  });
});
