import { describe, expect, it } from "vitest";
import { signInSchema, signUpSchema, emailOnlySchema } from "./auth";
import { requestSubmissionSchema } from "./requests";
import { courseSchema } from "./academics";
import { newPasswordSchema, profileSchema } from "./profile";
import { cmsPageSchema } from "./cms";

describe("auth schemas", () => {
  it("rejects a malformed email", () => {
    const res = signInSchema.safeParse({ email: "nope", password: "password1" });
    expect(res.success).toBe(false);
  });

  it("rejects a short password", () => {
    const res = signInSchema.safeParse({ email: "a@b.com", password: "123" });
    expect(res.success).toBe(false);
    if (!res.success) expect(res.error.issues[0].message).toBe("validation.passwordMin");
  });

  it("accepts a valid sign-in", () => {
    expect(signInSchema.safeParse({ email: "a@b.com", password: "password1" }).success).toBe(true);
  });

  it("requires a name on sign-up", () => {
    expect(
      signUpSchema.safeParse({ fullName: "A", email: "a@b.com", password: "password1" }).success,
    ).toBe(false);
  });

  it("trims the email before validating", () => {
    const res = emailOnlySchema.safeParse({ email: "  a@b.com  " });
    expect(res.success).toBe(true);
    if (res.success) expect(res.data.email).toBe("a@b.com");
  });
});

describe("request schema", () => {
  it("requires a title of at least 3 characters", () => {
    const res = requestSubmissionSchema.safeParse({ type: "document", title: "ab" });
    expect(res.success).toBe(false);
  });

  it("allows empty optional fields", () => {
    const res = requestSubmissionSchema.safeParse({
      type: "document",
      title: "Transcript copy",
      description: "",
      courseId: "",
      attachmentUrl: "",
    });
    expect(res.success).toBe(true);
  });

  it("requires both dates on a leave request", () => {
    const res = requestSubmissionSchema.safeParse({ type: "leave", title: "Family leave" });
    expect(res.success).toBe(false);
  });

  it("rejects a leave period that ends before it starts", () => {
    const res = requestSubmissionSchema.safeParse({
      type: "leave",
      title: "Family leave",
      leaveStart: "2026-05-10",
      leaveEnd: "2026-05-01",
    });
    expect(res.success).toBe(false);
  });

  it("accepts a well-formed leave period", () => {
    const res = requestSubmissionSchema.safeParse({
      type: "leave",
      title: "Family leave",
      leaveStart: "2026-05-01",
      leaveEnd: "2026-05-10",
    });
    expect(res.success).toBe(true);
  });

  it("rejects an unknown request type", () => {
    expect(requestSubmissionSchema.safeParse({ type: "nope", title: "abc" }).success).toBe(false);
  });
});

describe("course schema", () => {
  const base = {
    program_id: "11111111-1111-1111-1111-111111111111",
    code: "CS-101",
    title_ar: "برمجة",
    title_en: "Programming",
    credits: 3,
  };

  it("accepts a well-formed course", () => {
    expect(courseSchema.safeParse(base).success).toBe(true);
  });

  it("rejects credits out of range", () => {
    expect(courseSchema.safeParse({ ...base, credits: 99 }).success).toBe(false);
  });

  it("rejects a code with spaces", () => {
    expect(courseSchema.safeParse({ ...base, code: "CS 101" }).success).toBe(false);
  });

  it("coerces a numeric string for credits", () => {
    const res = courseSchema.safeParse({ ...base, credits: "3" });
    expect(res.success).toBe(true);
    if (res.success) expect(res.data.credits).toBe(3);
  });
});

describe("profile schemas", () => {
  it("rejects a phone with letters", () => {
    expect(profileSchema.safeParse({ locale: "en", phone: "abc" }).success).toBe(false);
  });

  it("requires both passwords to match", () => {
    const res = newPasswordSchema.safeParse({ password: "password1", confirm: "password2" });
    expect(res.success).toBe(false);
    if (!res.success) expect(res.error.issues[0].message).toBe("validation.passwordMatch");
  });

  it("accepts matching passwords", () => {
    expect(
      newPasswordSchema.safeParse({ password: "password1", confirm: "password1" }).success,
    ).toBe(true);
  });
});

describe("cms page schema", () => {
  const base = {
    slug: "about-us",
    type: "page",
    title_ar: "من نحن",
    title_en: "About us",
    is_published: true,
    sort_order: 0,
  };

  it("accepts a lowercase hyphenated slug", () => {
    expect(cmsPageSchema.safeParse(base).success).toBe(true);
  });

  it("rejects an uppercase slug", () => {
    expect(cmsPageSchema.safeParse({ ...base, slug: "About_Us" }).success).toBe(false);
  });
});
