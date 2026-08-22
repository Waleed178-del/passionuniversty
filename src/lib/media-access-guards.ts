/**
 * Pure, testable mirror of the `storage.objects` policies on the `media` bucket.
 *
 * The database policies remain the security boundary. These helpers let the app
 * refuse (and audit) an unauthorised media operation before it reaches Storage,
 * and let the test suite assert the invariants stay enforced.
 *
 * Keep in sync with the media bucket policies:
 *  - inserts: `cms/…` for staff/super_admin only,
 *             `course/<course_id>/…` for staff/super_admin or that course's instructor
 *  - reads:   staff/super_admin, the uploader, `cms/` assets referenced by a
 *             published CMS page (anon included), `course/<course_id>/…` for
 *             that course's instructor or enrolled students
 *  - updates/removals: staff/super_admin or the original uploader, and the
 *    resulting path must still satisfy the insert rule
 */

export const MEDIA_BUCKET_NAME = "media";

/** Roles that may author any media object in the bucket. */
export const MEDIA_ADMIN_ROLES = ["staff", "super_admin"] as const;

export type MediaAction = "insert" | "select" | "update" | "delete";

export type MediaActor = {
  /** Null for anonymous callers. */
  userId: string | null;
  roles: readonly string[];
  /** Course ids the actor is the assigned instructor of. */
  instructorOfCourseIds?: readonly string[];
  /** Course ids the actor is enrolled in. */
  enrolledCourseIds?: readonly string[];
};

export type MediaObject = {
  bucket: string;
  /** Object path inside the bucket, e.g. `course/<uuid>/file.png`. */
  path: string;
  /** `uploaded_by` on the stored object / media asset row. */
  ownerId?: string | null;
  /** Whether the referencing CMS page is published (drives anonymous reads). */
  cmsPublished?: boolean;
};

export type MediaDecision =
  | { allowed: true; scope: "admin" | "owner" | "instructor" | "student" | "public" }
  | { allowed: false; reason: MediaDenyReason };

export type MediaDenyReason =
  | "wrong_bucket"
  | "not_authenticated"
  | "unknown_folder"
  | "invalid_course_path"
  | "not_course_instructor"
  | "not_course_member"
  | "not_owner"
  | "role_required";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function uuidOrNull(value: string | undefined | null): string | null {
  return value && UUID_RE.test(value) ? value.toLowerCase() : null;
}

type Parsed =
  | { kind: "cms" }
  | { kind: "course"; courseId: string }
  | { kind: "invalid_course" }
  | { kind: "unknown" };

/** Splits a media object path into the folder shape the policies recognise. */
export function parseMediaPath(path: string): Parsed {
  const segments = path.split("/").filter((s) => s.length > 0);
  if (segments.length < 2) return { kind: "unknown" };
  if (segments[0] === "cms") return { kind: "cms" };
  if (segments[0] === "course") {
    const courseId = uuidOrNull(segments[1]);
    if (!courseId || segments.length < 3) return { kind: "invalid_course" };
    return { kind: "course", courseId };
  }
  return { kind: "unknown" };
}

function isAdmin(actor: MediaActor) {
  return actor.roles.some((r) => (MEDIA_ADMIN_ROLES as readonly string[]).includes(r));
}

function teaches(actor: MediaActor, courseId: string) {
  return (actor.instructorOfCourseIds ?? []).includes(courseId);
}

function enrolled(actor: MediaActor, courseId: string) {
  return (actor.enrolledCourseIds ?? []).includes(courseId);
}

/** May the actor author (create/overwrite) an object at this path? */
function canWritePath(actor: MediaActor, object: MediaObject): MediaDecision {
  if (isAdmin(actor)) return { allowed: true, scope: "admin" };
  const parsed = parseMediaPath(object.path);
  if (parsed.kind === "invalid_course") return { allowed: false, reason: "invalid_course_path" };
  if (parsed.kind === "unknown") return { allowed: false, reason: "unknown_folder" };
  if (parsed.kind === "cms") return { allowed: false, reason: "role_required" };
  if (!teaches(actor, parsed.courseId)) return { allowed: false, reason: "not_course_instructor" };
  return { allowed: true, scope: "instructor" };
}

/**
 * Single entry point: decides whether `actor` may perform `action` on `object`.
 * Returns a structured denial reason so callers can audit it.
 */
export function evaluateMediaAccess(
  action: MediaAction,
  actor: MediaActor,
  object: MediaObject,
): MediaDecision {
  if (object.bucket !== MEDIA_BUCKET_NAME) return { allowed: false, reason: "wrong_bucket" };

  const parsed = parseMediaPath(object.path);

  if (action === "select") {
    if (parsed.kind === "cms" && object.cmsPublished) return { allowed: true, scope: "public" };
    if (!actor.userId) return { allowed: false, reason: "not_authenticated" };
    if (isAdmin(actor)) return { allowed: true, scope: "admin" };
    if (object.ownerId && object.ownerId === actor.userId) return { allowed: true, scope: "owner" };
    if (parsed.kind === "course") {
      if (teaches(actor, parsed.courseId)) return { allowed: true, scope: "instructor" };
      if (enrolled(actor, parsed.courseId)) return { allowed: true, scope: "student" };
      return { allowed: false, reason: "not_course_member" };
    }
    if (parsed.kind === "cms") return { allowed: false, reason: "role_required" };
    if (parsed.kind === "invalid_course") return { allowed: false, reason: "invalid_course_path" };
    return { allowed: false, reason: "unknown_folder" };
  }

  if (!actor.userId) return { allowed: false, reason: "not_authenticated" };

  if (action === "insert") return canWritePath(actor, object);

  // update / delete: ownership (or admin) first, then the path must stay legal.
  if (!isAdmin(actor) && object.ownerId !== actor.userId) {
    return { allowed: false, reason: "not_owner" };
  }
  return canWritePath(actor, object);
}
