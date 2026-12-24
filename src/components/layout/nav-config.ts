import type { LucideIcon } from "lucide-react";

export interface NavItem {
  label: string;
  href: string;
  iconKey:
    | "dashboard"
    | "scholarships"
    | "career"
    | "projects"
    | "learning"
    | "research"
    | "higher-ed"
    | "productivity"
    | "profile";
  phase: 1 | 2 | 3;
  description: string;
}

export const SIDEBAR_NAV_ITEMS: NavItem[] = [
  {
    label: "Dashboard",
    href: "/dashboard",
    iconKey: "dashboard",
    phase: 1,
    description: "Your personal academic overview and profile summary.",
  },
  {
    label: "Scholarships & Opportunities",
    href: "/modules/scholarships",
    iconKey: "scholarships",
    phase: 2,
    description: "Curated scholarships, fellowships, and grant deadlines matched to your degree.",
  },
  {
    label: "Resume & Career",
    href: "/modules/resume-career",
    iconKey: "career",
    phase: 2,
    description: "Structured resume builder, career milestones, and application tracking.",
  },
  {
    label: "Projects & Portfolio",
    href: "/modules/projects",
    iconKey: "projects",
    phase: 2,
    description: "Document engineering, design, and academic projects in a clean portfolio.",
  },
  {
    label: "Learning Hub",
    href: "/modules/learning",
    iconKey: "learning",
    phase: 2,
    description: "Skill roadmaps, coursework checkpoints, and self-paced learning plans.",
  },
  {
    label: "Research & Innovation",
    href: "/modules/research",
    iconKey: "research",
    phase: 3,
    description: "Literature notes, publication drafts, and faculty collaboration logs.",
  },
  {
    label: "Higher Education",
    href: "/modules/higher-education",
    iconKey: "higher-ed",
    phase: 3,
    description: "Eligibility tracking and graduate programme planning built on your academic timeline.",
  },
  {
    label: "Productivity",
    href: "/modules/productivity",
    iconKey: "productivity",
    phase: 2,
    description: "Full planner, deadlines, and deep-work schedules expanding on Phase 1 tasks.",
  },
  {
    label: "My Profile & Settings",
    href: "/profile",
    iconKey: "profile",
    phase: 1,
    description: "Manage your personal details, academic timeline, privacy, and security.",
  },
];

export function findFutureModule(slug: string): NavItem | undefined {
  return SIDEBAR_NAV_ITEMS.find(
    (item) => item.phase > 1 && item.href === `/modules/${slug}`
  );
}

export type { LucideIcon };
