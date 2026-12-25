// ============================================================================
// STUDENT 360 — Phase 3 Domain Types
// Opportunities & Higher Education Ecosystem
// ============================================================================

export type AvailabilityStatus =
  | "open"
  | "upcoming"
  | "closed"
  | "check_official_portal";

export type RecordKind =
  | "official_directory"
  | "opportunity_listing"
  | "user_submitted";

export type RecordVerificationStatus =
  | "directory_reference"
  | "independently_verified"
  | "unverified"
  | "stale";

export type ScholarshipCategory =
  | "central_govt"
  | "state_govt"
  | "institution"
  | "private"
  | "merit"
  | "need_based"
  | "minority_category"
  | "postgraduate"
  | "fellowship_grant";

export type ScholarshipEligibilityStatus =
  | "eligible"
  | "potentially_eligible"
  | "not_eligible"
  | "unknown";

export interface ScholarshipEligibilityEvaluation {
  status: ScholarshipEligibilityStatus;
  reasons: string[];
  missingInfo: string[];
}

export interface Scholarship {
  id: string;
  user_id: string | null;
  name: string;
  provider: string;
  category: ScholarshipCategory;
  study_level: "ug" | "pg" | "doctoral" | "diploma" | "all";
  description: string;
  eligibility_summary: string;
  eligible_degrees: string[];
  eligible_departments: string[];
  eligible_years: number[];
  requires_income_check: boolean;
  requires_category_check: boolean;
  min_gpa_percent: number | null;
  financial_benefits: string | null;
  required_documents: string[];
  opening_date: string | null;
  deadline_date: string | null;
  official_url: string;
  source_name: string;
  source_url: string;
  availability_status: AvailabilityStatus;
  record_kind?: RecordKind;
  verification_status?: RecordVerificationStatus;
  retrieved_at: string;
  last_verified_at: string | null;
  created_at: string;
  updated_at: string;
  eligibility?: ScholarshipEligibilityEvaluation;
}

export type ScholarshipAppStatus =
  | "saved"
  | "preparing"
  | "submitted"
  | "under_review"
  | "awarded"
  | "rejected"
  | "withdrawn";

export interface ChecklistItem {
  label: string;
  done: boolean;
}

export interface ScholarshipApplication {
  id: string;
  user_id: string;
  scholarship_id: string;
  status: ScholarshipAppStatus;
  deadline_date: string | null;
  document_checklist: ChecklistItem[];
  notes: string | null;
  submitted_at: string | null;
  outcome_notes: string | null;
  created_at: string;
  updated_at: string;
  scholarship?: Scholarship;
}

// Opportunities
export type OpportunityType =
  | "internship"
  | "job"
  | "hackathon"
  | "fellowship"
  | "competition"
  | "student_programme"
  | "industry_challenge";

export type OpportunityAppStatus =
  | "interested"
  | "preparing"
  | "applied"
  | "interview"
  | "selected"
  | "rejected"
  | "withdrawn";

export interface OpportunityRelevance {
  label: "strong_alignment" | "partial_alignment" | "insufficient_requirements" | "explore";
  score: number | null;
  matchedSkills: string[];
  missingSkills: string[];
  explanation: string;
}

export interface Opportunity {
  id: string;
  user_id: string | null;
  title: string;
  organization: string;
  opportunity_type: OpportunityType;
  description: string;
  required_skills: string[];
  eligibility_text: string;
  eligible_degrees: string[];
  eligible_years: number[];
  location: string | null;
  work_mode: "remote" | "onsite" | "hybrid" | "unspecified";
  compensation_type: "paid" | "unpaid" | "prize" | "stipend" | "unspecified";
  compensation_text: string | null;
  deadline_date: string | null;
  official_url: string;
  source_name: string;
  source_url: string;
  availability_status: AvailabilityStatus;
  record_kind?: RecordKind;
  verification_status?: RecordVerificationStatus;
  retrieved_at: string;
  last_verified_at: string | null;
  created_at: string;
  updated_at: string;
  relevance?: OpportunityRelevance;
}

export interface OpportunityApplication {
  id: string;
  user_id: string;
  opportunity_id: string;
  status: OpportunityAppStatus;
  deadline_date: string | null;
  applied_at: string | null;
  follow_up_date: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
  opportunity?: Opportunity;
}

// Research & Innovation
export type ResearchSourceProvider = "openalex" | "crossref" | "arxiv" | "manual";

export interface ExternalResearchPaper {
  source_provider: ResearchSourceProvider;
  external_id: string;
  doi: string | null;
  title: string;
  authors: string[];
  abstract: string | null;
  published_date: string | null;
  venue: string | null;
  citation_count: number | null;
  is_open_access: boolean;
  open_access_url: string | null;
  source_url: string;
  retrieved_at: string;
}

export interface ResearchCollection {
  id: string;
  user_id: string;
  name: string;
  description: string | null;
  created_at: string;
  updated_at: string;
}

export interface SavedResearchPaper extends ExternalResearchPaper {
  id: string;
  user_id: string;
  collection_id: string | null;
  reading_status: "to_read" | "reading" | "completed";
  notes: string | null;
  annotations: string[];
  ai_summary: string | null;
  ai_summary_model: string | null;
  created_at: string;
  updated_at: string;
}

export interface ResearchIdea {
  id: string;
  user_id: string;
  title: string;
  description: string | null;
  topic_tags: string[];
  status: "exploring" | "drafting" | "active" | "archived";
  created_at: string;
  updated_at: string;
}

// Higher Education
export interface HigherEdEligibility {
  unlocked: boolean;
  isFinalYear: boolean;
  verificationStatus:
    | "unverified"
    | "pending"
    | "verified"
    | "rejected"
    | "requires_correction";
  verifiedAt: string | null;
  verificationSource: string | null;
  verificationNotes: string | null;
  currentAcademicYear: number | null;
  courseDurationYears: number | null;
  expectedGraduationYear: number | null;
  degreeType: string | null;
  reason: string;
  unlockRequirement: string;
}

export type HigherEdEntryType = "university_program" | "entrance_exam" | "study_abroad";

export interface HigherEdProgram {
  id: string;
  user_id: string | null;
  entry_type: HigherEdEntryType;
  name: string;
  institution: string;
  country: string;
  description: string;
  eligibility_summary: string;
  required_documents: string[];
  entrance_exams: string[];
  deadline_date: string | null;
  official_url: string;
  source_name: string;
  source_url: string;
  availability_status: AvailabilityStatus;
  record_kind?: RecordKind;
  verification_status?: RecordVerificationStatus;
  retrieved_at: string;
  last_verified_at: string | null;
  created_at: string;
  updated_at: string;
}

export type HigherEdAppStatus =
  | "saved"
  | "preparing_exam"
  | "preparing_application"
  | "applied"
  | "admitted"
  | "waitlisted"
  | "rejected"
  | "withdrawn";

export interface HigherEdApplication {
  id: string;
  user_id: string;
  program_id: string;
  status: HigherEdAppStatus;
  exam_plan: string | null;
  target_exam_date: string | null;
  deadline_date: string | null;
  checklist: ChecklistItem[];
  notes: string | null;
  created_at: string;
  updated_at: string;
  program?: HigherEdProgram;
}
