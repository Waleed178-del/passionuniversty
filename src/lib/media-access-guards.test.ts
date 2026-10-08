import { describe, it, expect } from "vitest";
import { evaluateMediaAccess, parseMediaPath, type MediaActor } from "@/lib/media-access-guards";

const COURSE = "11111111-1111-4111-8111-111111111111";
const OTHER_COURSE = "22222222-2222-4222-8222-222222222222";

const anon: MediaActor = { userId: null, roles: [] };
const student: MediaActor = { userId: "stu", roles: ["student"], enrolledCourseIds: [COURSE] };
const teacher: MediaActor = { userId: "tea", roles: ["teacher"], instructorOfCourseIds: [COURSE] };
const staff: MediaActor = { userId: "sta", roles: ["staff"] };

const cms = { bucket: "media", path: "cms/logo.png" };
const courseFile = { bucket: "media", path: `course/${COURSE}/notes.pdf` };

describe("media path parsing", () => {
  it("recognises the two authored folder shapes", () => {
    expect(parseMediaPath("cms/a.png")).toEqual({ kind: "cms" });
    expect(parseMediaPath(`course/${COURSE}/a.png`)).toEqual({ kind: "course", courseId: COURSE });
  });

  it("refuses course folders without a valid uuid or file segment", () => {
    expect(parseMediaPath("course/not-a-uuid/a.png").kind).toBe("invalid_course");
    expect(parseMediaPath(`course/${COURSE}`).kind).toBe("invalid_course");
    expect(parseMediaPath("random/a.png").kind).toBe("unknown");
  });
});

describe("media uploads", () => {
  it("blocks anonymous uploads", () => {
    expect(evaluateMediaAccess("insert", anon, cms)).toEqual({
      allowed: false,
      reason: "not_authenticated",
    });
  });

  it("allows staff into any folder", () => {
    expect(evaluateMediaAccess("insert", staff, cms).allowed).toBe(true);
    expect(evaluateMediaAccess("insert", staff, courseFile).allowed).toBe(true);
  });

  it("blocks non-staff from the cms folder", () => {
    expect(evaluateMediaAccess("insert", teacher, cms)).toEqual({
      allowed: false,
      reason: "role_required",
    });
    expect(evaluateMediaAccess("insert", student, cms).allowed).toBe(false);
  });

  it("allows only the assigned instructor into a course folder", () => {
    expect(evaluateMediaAccess("insert", teacher, courseFile).allowed).toBe(true);
    expect(
      evaluateMediaAccess("insert", teacher, {
        bucket: "media",
        path: `course/${OTHER_COURSE}/x.pdf`,
      }),
    ).toEqual({ allowed: false, reason: "not_course_instructor" });
    expect(evaluateMediaAccess("insert", student, courseFile)).toEqual({
      allowed: false,
      reason: "not_course_instructor",
    });
  });

  it("refuses unknown folders and malformed course paths", () => {
    expect(
      evaluateMediaAccess("insert", teacher, { bucket: "media", path: "loose/x.png" }),
    ).toEqual({ allowed: false, reason: "unknown_folder" });
    expect(
      evaluateMediaAccess("insert", teacher, { bucket: "media", path: "course/abc/x.png" }),
    ).toEqual({ allowed: false, reason: "invalid_course_path" });
  });

  it("refuses objects outside the media bucket", () => {
    expect(evaluateMediaAccess("insert", staff, { bucket: "private-docs", path: "cms/a" })).toEqual(
      {
        allowed: false,
        reason: "wrong_bucket",
      },
    );
  });
});

describe("media edits and removals", () => {
  for (const action of ["update", "delete"] as const) {
    it(`${action}: only the uploader or staff, and never for someone else's object`, () => {
      const owned = { ...courseFile, ownerId: "tea" };
      const foreign = { ...courseFile, ownerId: "someone-else" };
      expect(evaluateMediaAccess(action, teacher, owned).allowed).toBe(true);
      expect(evaluateMediaAccess(action, teacher, foreign)).toEqual({
        allowed: false,
        reason: "not_owner",
      });
      expect(evaluateMediaAccess(action, staff, foreign).allowed).toBe(true);
      expect(evaluateMediaAccess(action, student, { ...cms, ownerId: "stu" })).toEqual({
        allowed: false,
        reason: "role_required",
      });
    });

    it(`${action}: an owner cannot move the object into a course they do not teach`, () => {
      expect(
        evaluateMediaAccess(action, teacher, {
          bucket: "media",
          path: `course/${OTHER_COURSE}/x.pdf`,
          ownerId: "tea",
        }),
      ).toEqual({ allowed: false, reason: "not_course_instructor" });
    });

    it(`${action}: objects with no owner are not writable by non-staff`, () => {
      expect(evaluateMediaAccess(action, teacher, courseFile)).toEqual({
        allowed: false,
        reason: "not_owner",
      });
    });
  }
});

describe("media reads", () => {
  it("lets anonymous visitors read published cms assets only", () => {
    expect(evaluateMediaAccess("select", anon, { ...cms, cmsPublished: true })).toEqual({
      allowed: true,
      scope: "public",
    });
    expect(evaluateMediaAccess("select", anon, { ...cms, cmsPublished: false })).toEqual({
      allowed: false,
      reason: "not_authenticated",
    });
  });

  it("scopes course assets to that course's instructor and enrolled students", () => {
    expect(evaluateMediaAccess("select", teacher, courseFile)).toEqual({
      allowed: true,
      scope: "instructor",
    });
    expect(evaluateMediaAccess("select", student, courseFile)).toEqual({
      allowed: true,
      scope: "student",
    });
    expect(
      evaluateMediaAccess("select", student, {
        bucket: "media",
        path: `course/${OTHER_COURSE}/x.pdf`,
      }),
    ).toEqual({ allowed: false, reason: "not_course_member" });
  });

  it("always lets the uploader and staff read their objects", () => {
    expect(evaluateMediaAccess("select", student, { ...cms, ownerId: "stu" })).toEqual({
      allowed: true,
      scope: "owner",
    });
    expect(evaluateMediaAccess("select", staff, cms)).toEqual({ allowed: true, scope: "admin" });
  });

  it("does not grant unpublished cms reads to a plain signed-in user", () => {
    expect(evaluateMediaAccess("select", student, cms)).toEqual({
      allowed: false,
      reason: "role_required",
    });
  });
});
