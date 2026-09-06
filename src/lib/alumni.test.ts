import { describe, expect, it } from "vitest";
import {
  canContact,
  currentEmployment,
  outcomeRate,
  SaveEmploymentInput,
} from "@/lib/alumni.schemas";

describe("alumni helpers", () => {
  it("treats a missing consent flag as no consent", () => {
    expect(canContact({ contact_consent: true })).toBe(true);
    expect(canContact({ contact_consent: false })).toBe(false);
    expect(canContact({})).toBe(false);
  });

  it("picks the newest open job as the current one", () => {
    const jobs = [
      { started_on: "2020-01-01", ended_on: "2022-01-01" },
      { started_on: "2022-02-01", ended_on: null },
      { started_on: "2023-05-01", ended_on: null },
    ];
    expect(currentEmployment(jobs)?.started_on).toBe("2023-05-01");
    expect(currentEmployment([{ started_on: "2020-01-01", ended_on: "2021-01-01" }])).toBeNull();
  });

  it("reports the outcome rate to one decimal and never divides by zero", () => {
    expect(outcomeRate({ withOutcome: 0, total: 0 })).toBe(0);
    expect(outcomeRate({ withOutcome: 1, total: 3 })).toBe(33.3);
    expect(outcomeRate({ withOutcome: 4, total: 4 })).toBe(100);
  });

  it("refuses an employment record that ends before it starts", () => {
    const base = {
      alumniId: "11111111-1111-1111-1111-111111111111",
      employer: "Acme",
      jobTitle: "Analyst",
      startedOn: "2024-01-10",
    };
    expect(SaveEmploymentInput.safeParse({ ...base, endedOn: "2023-12-01" }).success).toBe(false);
    expect(SaveEmploymentInput.safeParse({ ...base, endedOn: "2024-06-01" }).success).toBe(true);
  });
});
