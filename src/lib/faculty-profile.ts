/**
 * Static, locale-independent presentation data for each faculty page.
 *
 * The short code mirrors `faculties.code` in the catalogue, so the code shown
 * next to the faculty name on the public page is the same identifier used
 * internally. Images are bundled campus photography — one per faculty — and
 * never invented per request.
 */
import {
  BookOpenText,
  Brain,
  Briefcase,
  Cpu,
  Globe2,
  Plane,
  RadioTower,
  type LucideIcon,
} from "lucide-react";
import { COLLEGE_SLUGS, type CollegeSlug } from "@/lib/program-filters";

import imgComputing from "@/assets/research.jpg?format=webp&w=1200&quality=72&as=url";
import imgMedia from "@/assets/community.jpg?format=webp&w=1200&quality=72&as=url";
import imgIslamic from "@/assets/hero-building.jpg?format=webp&w=1200&quality=72&as=url";
import imgEducation from "@/assets/campus-life.jpg?format=webp&w=1200&quality=72&as=url";
import imgBusiness from "@/assets/business.jpg?format=webp&w=1200&quality=72&as=url";
import imgHumanities from "@/assets/leadership.jpg?format=webp&w=1200&quality=72&as=url";
import imgTourism from "@/assets/graduation.jpg?format=webp&w=1200&quality=72&as=url";

export type FacultyProfile = {
  /** Matches `faculties.code`; displayed beside the faculty name. */
  code: string;
  icon: LucideIcon;
  image: string;
};

export const FACULTY_PROFILES: Record<CollegeSlug, FacultyProfile> = {
  "computing-ai": { code: "CAI", icon: Cpu, image: imgComputing },
  "media-communication": { code: "MCT", icon: RadioTower, image: imgMedia },
  "islamic-studies": { code: "DIS", icon: BookOpenText, image: imgIslamic },
  "education-psychology": { code: "EPS", icon: Brain, image: imgEducation },
  "business-administration": { code: "IBA", icon: Briefcase, image: imgBusiness },
  "humanities-social": { code: "HSS", icon: Globe2, image: imgHumanities },
  "tourism-hospitality": { code: "THM", icon: Plane, image: imgTourism },
};

/** Section anchors, in the order the faculty page renders them. */
export const FACULTY_SECTIONS = [
  "about",
  "degrees",
  "specializations",
  "highlights",
  "admission",
  "staff",
  "news",
  "faqs",
] as const;

export type FacultySection = (typeof FACULTY_SECTIONS)[number];

export function isFacultySlug(value: string): value is CollegeSlug {
  return (COLLEGE_SLUGS as readonly string[]).includes(value);
}
