/**
 * Static, locale-independent presentation data for each faculty page.
 *
 * The short code mirrors `faculties.code` in the catalogue, so the code shown
 * next to the faculty name on the public page is the same identifier used
 * internally. Each image is the matching faculty artwork supplied for the
 * public faculty pages and served through the project asset CDN.
 */
import {
  BookOpenText,
  Brain,
  Briefcase,
  Cpu,
  Globe2,
  Landmark,
  RadioTower,
  type LucideIcon,
} from "lucide-react";
import { COLLEGE_SLUGS, type CollegeSlug } from "@/lib/program-filters";

import imgComputing from "@/assets/faculties/faculty-computing-ai.jpeg.asset.json";
import imgMedia from "@/assets/faculties/faculty-media-communication.jpeg.asset.json";
import imgIslamic from "@/assets/faculties/faculty-islamic-studies.jpeg.asset.json";
import imgEducation from "@/assets/faculties/faculty-education-psychology.jpeg.asset.json";
import imgBusiness from "@/assets/faculties/faculty-business-administration.jpeg.asset.json";
import imgHumanities from "@/assets/faculties/faculty-humanities-social.jpeg.asset.json";
import imgDiplomatic from "@/assets/faculties/faculty-diplomatic-political.jpg?format=webp&w=1200&quality=72&as=url";

export type FacultyProfile = {
  /** Matches `faculties.code`; displayed beside the faculty name. */
  code: string;
  icon: LucideIcon;
  image: string;
};

export const FACULTY_PROFILES: Record<CollegeSlug, FacultyProfile> = {
  "computing-ai": { code: "CCA", icon: Cpu, image: imgComputing.url },
  "business-administration": { code: "CIBA", icon: Briefcase, image: imgBusiness.url },
  "diplomatic-political": { code: "CPSD", icon: Landmark, image: imgDiplomatic },
  "media-communication": { code: "MCT", icon: RadioTower, image: imgMedia.url },
  "education-psychology": { code: "CEPS", icon: Brain, image: imgEducation.url },
  "humanities-social": { code: "CHSS", icon: Globe2, image: imgHumanities.url },
  "islamic-studies": { code: "CDIS", icon: BookOpenText, image: imgIslamic.url },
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
