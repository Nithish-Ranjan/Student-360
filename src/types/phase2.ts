// ============================================================================
// STUDENT 360 — Phase 2 Domain Types
// ============================================================================

export type ResumeTemplate =
  | "classic_editorial"
  | "modern_minimal"
  | "compact_technical";

export interface ResumePersonalInfo {
  full_name: string;
  email: string;
  phone: string;
  location: string;
  linkedin_url: string;
  github_url: string;
  portfolio_url: string;
  headline: string;
}

export interface ResumeEducationItem {
  id: string;
  institution: string;
  degree: string;
  field: string;
  start_date: string;
  end_date: string;
  gpa: string;
  highlights: string;
}

export interface ResumeProjectItem {
  id: string;
  name: string;
  role: string;
  tech_stack: string;
  url: string;
  start_date: string;
  end_date: string;
  description: string;
}

export interface ResumeExperienceItem {
  id: string;
  organization: string;
  role: string;
  location: string;
  start_date: string;
  end_date: string;
  current: boolean;
  description: string;
}

export interface ResumeCertificationItem {
  id: string;
  name: string;
  issuer: string;
  date: string;
  url: string;
}

export interface ResumeContent {
  personal: ResumePersonalInfo;
  summary: string;
  education: ResumeEducationItem[];
  technical_skills: string[];
  soft_skills: string[];
  projects: ResumeProjectItem[];
  internships: ResumeExperienceItem[];
  work_experience: ResumeExperienceItem[];
  certifications: ResumeCertificationItem[];
  achievements: string[];
  extracurriculars: string[];
}

export interface StudentResume {
  id: string;
  user_id: string;
  title: string;
  template: ResumeTemplate;
  is_primary: boolean;
  content: ResumeContent;
  source_file_path?: string | null;
  source_file_name?: string | null;
  source_file_mime?: string | null;
  source_file_hash?: string | null;
  extraction_status?: "manual" | "extracted" | "reviewed";
  created_at: string;
  updated_at: string;
}

export interface ResumeAnalysisRecord {
  id: string;
  user_id: string;
  resume_id: string;
  overall_score: number | null;
  summary: string;
  clarity_notes: string | null;
  structure_notes: string | null;
  completeness_notes: string | null;
  relevance_notes: string | null;
  formatting_feedback?: string | null;
  content_feedback?: string | null;
  strengths: string[];
  weaknesses?: string[];
  missing_info: string[];
  recommendations: string[];
  model_used: string;
  created_at: string;
}

export interface JobMatchRecord {
  id: string;
  user_id: string;
  resume_id: string | null;
  job_title: string | null;
  company_name: string | null;
  job_description: string;
  match_score: number;
  explanation: string;
  qualification_match?: string | null;
  matching_skills: string[];
  missing_skills: string[];
  relevant_experience: string[];
  improvement_areas?: string[];
  recommendations: string[];
  model_used: string;
  created_at: string;
}

export interface SkillGapResourceSuggestion {
  title: string;
  reason: string;
  url?: string | null;
}

export interface SkillGapProjectSuggestion {
  title: string;
  description: string;
  skills_practiced: string[];
}

export interface SkillGapAnalysisRecord {
  id: string;
  user_id: string;
  resume_id: string | null;
  target_role: string;
  required_skills: string[];
  current_skills: string[];
  partially_matching_skills?: string[];
  strengths: string[];
  skill_gaps: string[];
  improvement_plan?: string[];
  recommended_resources: SkillGapResourceSuggestion[];
  recommended_projects: SkillGapProjectSuggestion[];
  model_used: string;
  created_at: string;
}

// Learning Hub
export type LearningDifficulty = "beginner" | "intermediate" | "advanced";
export type LearningResourceType =
  | "course"
  | "documentation"
  | "roadmap"
  | "tutorial"
  | "book"
  | "video";
export type LearningProgressStatus = "planned" | "in_progress" | "completed";

export interface LearningResource {
  id: string;
  user_id: string | null;
  title: string;
  provider: string;
  description: string | null;
  category: string;
  skill_tags: string[];
  difficulty: LearningDifficulty;
  resource_type: LearningResourceType;
  external_url: string;
  is_external: boolean;
  is_verified: boolean;
  estimated_hours: number | null;
  created_at: string;
  updated_at: string;
}

export interface LearningPath {
  id: string;
  user_id: string;
  title: string;
  target_role: string | null;
  description: string | null;
  status: "active" | "completed" | "archived";
  created_at: string;
  updated_at: string;
}

export interface LearningProgressEntry {
  id: string;
  user_id: string;
  path_id: string | null;
  resource_id: string | null;
  title: string;
  topic: string | null;
  provider: string | null;
  external_url: string | null;
  is_bookmarked: boolean;
  status: LearningProgressStatus;
  progress_percent: number;
  notes: string | null;
  target_date: string | null;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface LearningGoal {
  id: string;
  user_id: string;
  title: string;
  target_skill: string | null;
  target_date: string | null;
  status: "active" | "completed";
  completed_at: string | null;
  created_at: string;
  updated_at: string;
}

// Projects, GitHub & Portfolio
export type ProjectStatus = "planned" | "in_progress" | "completed" | "archived";
export type ProjectPublicationStatus =
  | "draft"
  | "needs_review"
  | "ready_to_publish"
  | "published"
  | "unpublished";

export interface ProjectAttachment {
  path: string;
  name: string;
  mime_type: string;
  size: number;
  uploaded_at: string;
  signed_url?: string | null;
}

export interface StudentProject {
  id: string;
  user_id: string;
  title: string;
  short_summary: string | null;
  description: string | null;
  category: string;
  tech_stack: string[];
  status: ProjectStatus;
  start_date: string | null;
  end_date: string | null;
  contribution: string | null;
  outcomes: string | null;
  repo_url: string | null;
  live_url: string | null;
  github_repo_full_name: string | null;
  ai_summary: string | null;
  attachments: ProjectAttachment[];
  is_featured: boolean;
  show_in_portfolio: boolean;
  publication_status?: ProjectPublicationStatus;
  last_reviewed_at?: string | null;
  published_at?: string | null;
  review_summary?: Record<string, unknown> | null;
  created_at: string;
  updated_at: string;
}

export interface GitHubConnection {
  user_id: string;
  github_user_id: number;
  github_login: string;
  github_name: string | null;
  avatar_url: string | null;
  profile_url: string | null;
  scope: string | null;
  connected_at: string;
  updated_at: string;
}

export interface GitHubRepoAnalysis {
  technologies: string[];
  architecture_notes: string;
  strengths: string[];
  improvements: string[];
  summary: string;
  model_used: string;
}

export interface GitHubSelectedRepo {
  id: string;
  user_id: string;
  repo_id: number;
  full_name: string;
  name: string;
  description: string | null;
  html_url: string;
  homepage: string | null;
  language: string | null;
  topics: string[];
  is_private: boolean;
  stargazers_count: number;
  forks_count: number;
  default_branch: string | null;
  pushed_at: string | null;
  analysis_json: GitHubRepoAnalysis | null;
  ai_summary: string | null;
  analyzed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface PortfolioSocialLinks {
  github?: string | null;
  linkedin?: string | null;
  website?: string | null;
  twitter?: string | null;
}

export type PortfolioTheme =
  | "editorial_ivory"
  | "sage_minimal"
  | "classic_academic";

export type PortfolioSectionKey =
  | "about"
  | "education"
  | "skills"
  | "experience"
  | "internships"
  | "projects"
  | "certifications"
  | "achievements";

export interface PortfolioSettings {
  user_id: string;
  slug: string;
  is_public: boolean;
  headline: string | null;
  bio: string | null;
  achievements: string[];
  theme: PortfolioTheme;
  section_order?: PortfolioSectionKey[];
  show_email: boolean;
  show_phone: boolean;
  show_college: boolean;
  show_course: boolean;
  show_skills: boolean;
  show_interests: boolean;
  show_career_goals: boolean;
  show_achievements: boolean;
  show_projects: boolean;
  show_education?: boolean;
  show_experience?: boolean;
  show_internships?: boolean;
  show_certifications?: boolean;
  resume_snapshot?: Partial<ResumeContent>;
  last_synced_resume_id?: string | null;
  last_synced_at?: string | null;
  social_links: PortfolioSocialLinks;
  created_at: string;
  updated_at: string;
}

export interface PublicPortfolioPayload {
  slug: string;
  theme: PortfolioTheme;
  headline: string | null;
  bio: string | null;
  social_links: PortfolioSocialLinks;
  section_order?: PortfolioSectionKey[];
  full_name: string;
  email: string | null;
  phone: string | null;
  college_name: string | null;
  course_name: string | null;
  degree_type: string | null;
  department: string | null;
  current_academic_year: number | null;
  course_duration_years: number | null;
  expected_graduation_year: number | null;
  skills: string[];
  technical_skills?: string[];
  soft_skills?: string[];
  interests: string[];
  career_goals: string | null;
  achievements: string[];
  extracurriculars?: string[];
  education?: ResumeEducationItem[];
  work_experience?: ResumeExperienceItem[];
  internships?: ResumeExperienceItem[];
  certifications?: ResumeCertificationItem[];
  resume_projects?: ResumeProjectItem[];
  projects: {
    id: string;
    title: string;
    short_summary: string | null;
    description: string | null;
    category: string;
    tech_stack: string[];
    status: ProjectStatus;
    start_date: string | null;
    end_date: string | null;
    contribution: string | null;
    outcomes: string | null;
    repo_url: string | null;
    live_url: string | null;
    ai_summary: string | null;
    is_featured: boolean;
  }[];
  updated_at: string;
}

// Productivity
export type TaskPriority = "low" | "medium" | "high";
export type ScheduleCategory =
  | "study"
  | "class"
  | "project"
  | "career"
  | "personal"
  | "deadline";

export interface ScheduleEntry {
  id: string;
  user_id: string;
  title: string;
  category: ScheduleCategory;
  entry_date: string;
  start_time: string;
  end_time: string;
  location: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface FocusSession {
  id: string;
  user_id: string;
  task_id: string | null;
  title: string;
  planned_minutes: number;
  actual_seconds: number;
  status: "completed" | "cancelled";
  started_at: string;
  ended_at: string;
  notes: string | null;
  created_at: string;
}
