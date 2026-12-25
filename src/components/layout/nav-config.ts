import type { LucideIcon } from "lucide-react";

export interface NavItem {
  label: string;
  href: string;
  iconKey:
    | "dashboard"
    | "scholarships"
    | "opportunities"
    | "career"
    | "projects"
    | "learning"
    | "research"
    | "higher-ed"
    | "productivity"
    | "profile";
  phase: 1 | 2 | 3;
  implemented: boolean;
  description: string;
}

export const SIDEBAR_NAV_ITEMS: NavItem[] = [
  {
    label: "Dashboard",
    href: "/dashboard",
    iconKey: "dashboard",
    phase: 1,
    implemented: true,
    description: "Your personal academic overview and profile summary.",
  },
  {
    label: "Scholarships",
    href: "/modules/scholarships",
    iconKey: "scholarships",
    phase: 3,
    implemented: true,
    description: "Official government and foundation scholarships evaluated against your verified profile.",
  },
  {
    label: "Opportunities",
    href: "/modules/opportunities",
    iconKey: "opportunities",
    phase: 3,
    implemented: true,
    description: "Internships, jobs, hackathons, competitions, and student programmes with transparent matching.",
  },
  {
    label: "Resume & Career",
    href: "/modules/resume-career",
    iconKey: "career",
    phase: 2,
    implemented: true,
    description: "Structured resume builder, AI analysis, job description matcher, and skill gap analysis.",
  },
  {
    label: "Projects & Portfolio",
    href: "/modules/projects",
    iconKey: "projects",
    phase: 2,
    implemented: true,
    description: "Document projects, connect GitHub OAuth repositories, and publish a privacy-controlled portfolio.",
  },
  {
    label: "Learning Hub",
    href: "/modules/learning",
    iconKey: "learning",
    phase: 2,
    implemented: true,
    description: "Verified external resources, learning paths, progress tracking, and personalized next steps.",
  },
  {
    label: "Research & Innovation",
    href: "/modules/research",
    iconKey: "research",
    phase: 3,
    implemented: true,
    description: "Live scholarly search (OpenAlex, Crossref, arXiv), reading list, notes, and AI abstract explanations.",
  },
  {
    label: "Higher Education",
    href: "/modules/higher-education",
    iconKey: "higher-ed",
    phase: 3,
    implemented: true,
    description: "Final-year gated postgraduate planning, entrance exams, and application tracking.",
  },
  {
    label: "Productivity",
    href: "/modules/productivity",
    iconKey: "productivity",
    phase: 2,
    implemented: true,
    description: "Tasks, priorities, deadlines, daily/weekly schedules, and focused work timer.",
  },
  {
    label: "My Profile & Settings",
    href: "/profile",
    iconKey: "profile",
    phase: 1,
    implemented: true,
    description: "Manage your personal details, academic timeline, privacy, and security.",
  },
];

export function findFutureModule(slug: string): NavItem | undefined {
  return SIDEBAR_NAV_ITEMS.find(
    (item) => !item.implemented && item.href === `/modules/${slug}`
  );
}

export type { LucideIcon };
