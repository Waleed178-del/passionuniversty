import { describe, expect, it } from "vitest";
import { ComponentMarksInput, componentOutcome, componentTotal } from "./component-grades";
const marks = {
  enrollmentId: "44444444-4444-4444-8444-000000000001",
  practicalMax: 40,
  theoreticalMax: 60,
  practicalScore: 20,
  theoreticalScore: 40,
  released: true,
};
describe("practical and theoretical marks", () => {
  it("passes exactly at 60", () => expect(componentOutcome(60)).toBe("pass"));
  it("fails below 60", () => expect(componentOutcome(59.99)).toBe("fail"));
  it("accepts the full total of 100", () => {
    expect(
      ComponentMarksInput.safeParse({ ...marks, practicalScore: 40, theoreticalScore: 60 }).success,
    ).toBe(true);
    expect(componentOutcome(100)).toBe("pass");
  });
  it("requires maxima to total 100", () =>
    expect(ComponentMarksInput.safeParse({ ...marks, theoreticalMax: 50 }).success).toBe(false));
  it("rejects marks above their maximum", () =>
    expect(ComponentMarksInput.safeParse({ ...marks, practicalScore: 41 }).success).toBe(false));
  it("does not treat an unentered mark as zero or publish it", () => {
    expect(componentTotal({ ...marks, practicalScore: null })).toBeNull();
    expect(ComponentMarksInput.safeParse({ ...marks, practicalScore: null }).success).toBe(false);
    expect(
      ComponentMarksInput.safeParse({ ...marks, practicalScore: null, released: false }).success,
    ).toBe(true);
  });
  it("allows a zero-maximum component only with zero earned marks", () => {
    expect(
      ComponentMarksInput.safeParse({
        ...marks,
        practicalMax: 0,
        practicalScore: 0,
        theoreticalMax: 100,
      }).success,
    ).toBe(true);
    expect(
      ComponentMarksInput.safeParse({
        ...marks,
        practicalMax: 0,
        practicalScore: 1,
        theoreticalMax: 100,
      }).success,
    ).toBe(false);
  });
});
