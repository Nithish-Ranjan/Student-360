import { z } from "zod";

const optStr = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .nullable()
    .transform((v) => (v && v.length > 0 ? v : null));

const optDate = z.preprocess(
  (v) => (typeof v === "string" && v.trim() === "" ? null : v),
  z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD date format.")
    .optional()
    .nullable()
);

const httpUrl = z
  .string()
  .trim()
  .url("Enter a valid http:// or https:// URL.")
  .refine((u) => /^https?:\/\/.+/i.test(u), "URL must start with http:// or https://");

export const checklistItemSchema = z.object({
  label: z.string().trim().min(1).max(200),
  done: z.boolean().default(false),
});

// Scholarships
export const scholarshipCreateSchema = z.object({
  name: z.string().trim().min(3).max(200),
  provider: z.string().trim().min(2).max(160),
  category: z
    .enum([
      "central_govt",
      "state_govt",
      "institution",
      "private",
      "merit",
      "need_based",
      "minority_category",
      "postgraduate",
      "fellowship_grant",
    ])
    .default("private"),
  study_level: z.enum(["ug", "pg", "doctoral", "diploma", "all"]).default("all"),
  description: z.string().trim().min(10).max(2000),
  eligibility_summary: z.string().trim().max(1000).default("Verify eligibility on official portal."),
  eligible_degrees: z.array(z.string().trim().max(100)).max(15).default([]),
  eligible_departments: z.array(z.string().trim().max(100)).max(15).default([]),
  eligible_years: z.array(z.coerce.number().int().min(1).max(8)).max(8).default([]),
  requires_income_check: z.boolean().default(false),
  requires_category_check: z.boolean().default(false),
  min_gpa_percent: z.preprocess(
    (v) => (v === "" || v === null || v === undefined ? null : Number(v)),
    z.number().min(0).max(100).nullable().optional()
  ),
  financial_benefits: optStr(500),
  required_documents: z.array(z.string().trim().max(120)).max(20).default([]),
  opening_date: optDate,
  deadline_date: optDate,
  official_url: httpUrl,
  source_name: z.string().trim().min(2).max(160).optional(),
  availability_status: z
    .enum(["open", "upcoming", "closed", "check_official_portal"])
    .default("check_official_portal"),
});

export const scholarshipAppUpsertSchema = z.object({
  scholarship_id: z.string().uuid(),
  status: z
    .enum(["saved", "preparing", "submitted", "under_review", "awarded", "rejected", "withdrawn"])
    .default("saved"),
  deadline_date: optDate,
  document_checklist: z.array(checklistItemSchema).max(30).optional(),
  notes: optStr(3000),
  submitted_at: optDate,
  outcome_notes: optStr(1000),
});

// Opportunities
export const opportunityCreateSchema = z.object({
  title: z.string().trim().min(3).max(200),
  organization: z.string().trim().min(2).max(160),
  opportunity_type: z.enum([
    "internship",
    "job",
    "hackathon",
    "fellowship",
    "competition",
    "student_programme",
    "industry_challenge",
  ]),
  description: z.string().trim().min(10).max(2500),
  required_skills: z.array(z.string().trim().max(60)).max(25).default([]),
  eligibility_text: z.string().trim().max(600).default("Verify eligibility on official posting."),
  location: optStr(160),
  work_mode: z.enum(["remote", "onsite", "hybrid", "unspecified"]).default("unspecified"),
  compensation_type: z
    .enum(["paid", "unpaid", "prize", "stipend", "unspecified"])
    .default("unspecified"),
  compensation_text: optStr(200),
  deadline_date: optDate,
  official_url: httpUrl,
  source_name: z.string().trim().min(2).max(160).optional(),
  availability_status: z
    .enum(["open", "upcoming", "closed", "check_official_portal"])
    .default("check_official_portal"),
});

export const opportunityAppUpsertSchema = z.object({
  opportunity_id: z.string().uuid(),
  status: z
    .enum(["interested", "preparing", "applied", "interview", "selected", "rejected", "withdrawn"])
    .default("interested"),
  deadline_date: optDate,
  applied_at: optDate,
  follow_up_date: optDate,
  notes: optStr(3000),
});

// Research
export const researchSavePaperSchema = z.object({
  collection_id: z.string().uuid().optional().nullable(),
  source_provider: z.enum(["openalex", "crossref", "arxiv", "manual"]),
  external_id: z.string().trim().min(1).max(300),
  doi: optStr(200),
  title: z.string().trim().min(2).max(600),
  authors: z.array(z.string().trim().max(160)).max(30).default([]),
  abstract: optStr(4000),
  published_date: optStr(40),
  venue: optStr(260),
  citation_count: z.number().int().min(0).nullable().optional(),
  is_open_access: z.boolean().default(false),
  open_access_url: optStr(600),
  source_url: httpUrl,
  reading_status: z.enum(["to_read", "reading", "completed"]).default("to_read"),
  notes: optStr(5000),
});

export const researchPaperUpdateSchema = z.object({
  collection_id: z.string().uuid().optional().nullable(),
  reading_status: z.enum(["to_read", "reading", "completed"]).optional(),
  notes: optStr(5000),
  annotations: z.array(z.string().trim().min(1).max(500)).max(30).optional(),
});

export const researchCollectionCreateSchema = z.object({
  name: z.string().trim().min(2).max(120),
  description: optStr(500),
});

export const researchIdeaCreateSchema = z.object({
  title: z.string().trim().min(2).max(200),
  description: optStr(3000),
  topic_tags: z.array(z.string().trim().max(60)).max(15).default([]),
  status: z.enum(["exploring", "drafting", "active", "archived"]).default("exploring"),
});

// Higher Education
export const higherEdProgramCreateSchema = z.object({
  entry_type: z.enum(["university_program", "entrance_exam", "study_abroad"]),
  name: z.string().trim().min(3).max(200),
  institution: z.string().trim().min(2).max(160),
  country: z.string().trim().min(2).max(100).default("India"),
  description: z.string().trim().min(10).max(2000),
  eligibility_summary: z.string().trim().max(1000).default("Verify criteria on official portal."),
  required_documents: z.array(z.string().trim().max(120)).max(20).default([]),
  entrance_exams: z.array(z.string().trim().max(80)).max(10).default([]),
  deadline_date: optDate,
  official_url: httpUrl,
  source_name: z.string().trim().min(2).max(160).optional(),
  availability_status: z
    .enum(["open", "upcoming", "closed", "check_official_portal"])
    .default("check_official_portal"),
});

export const higherEdAppUpsertSchema = z.object({
  program_id: z.string().uuid(),
  status: z
    .enum([
      "saved",
      "preparing_exam",
      "preparing_application",
      "applied",
      "admitted",
      "waitlisted",
      "rejected",
      "withdrawn",
    ])
    .default("saved"),
  exam_plan: optStr(500),
  target_exam_date: optDate,
  deadline_date: optDate,
  checklist: z.array(checklistItemSchema).max(30).optional(),
  notes: optStr(3000),
});
