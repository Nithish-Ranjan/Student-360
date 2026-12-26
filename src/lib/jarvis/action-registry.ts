import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { JarvisActionName, JarvisActionResult } from "@/types/jarvis";
import { profileUpdateSchema, taskCreateSchema } from "@/features/profile/validation";
import {
  ensureStudentProfileRow,
  formatProfileDatabaseError,
  verifyProfileFieldsMatch,
} from "@/lib/security/profile";
import { resumeContentToPlainText } from "@/features/career/resume-helpers";
import { auditResumeLocally, computeSkillGapLocally } from "@/lib/ai/local-nlp";
import {
  checkHigherEducationEligibility,
  evaluateScholarshipEligibility,
} from "@/lib/phase3/eligibility";
import {
  GeminiStructuredError,
  generateStructuredJson,
} from "@/lib/gemini/structured";
import {
  getDecryptedGitHubToken,
  githubFetch,
  isGitHubOAuthConfigured,
  type GitHubApiRepo,
} from "@/lib/github/client";
import type { StudentProfile, StudentTask } from "@/types/database";
import type { ResumeContent } from "@/types/phase2";

export interface ActionExecutionContext {
  userId: string;
  userEmail?: string;
  userMetadata?: Record<string, unknown>;
  supabase: SupabaseClient;
  clientRequestId?: string;
}

export interface RegisteredJarvisAction {
  name: JarvisActionName;
  description: string;
  inputSchema: z.ZodTypeAny;
  requiresAuth: boolean;
  requiresConfirmation: boolean;
  execute: (
    params: unknown,
    ctx: ActionExecutionContext
  ) => Promise<JarvisActionResult>;
}

const emptySchema = z.object({}).strict();

const optionalNullableInt = (min: number, max: number, label: string) =>
  z.preprocess(
    (v) => {
      if (v === undefined) return undefined;
      if (v === null || v === "") return null;
      return typeof v === "string" ? Number(v.trim()) : v;
    },
    z
      .number({ invalid_type_error: `${label} must be a number.` })
      .int(`${label} must be a whole number.`)
      .min(min, `${label} must be at least ${min}.`)
      .max(max, `${label} cannot exceed ${max}.`)
      .nullable()
      .optional()
  );

const updateProfileActionSchema = z
  .object({
    full_name: z.string().trim().min(2).max(120).optional(),
    phone: z.string().trim().max(30).nullable().optional(),
    college_name: z.string().trim().max(160).nullable().optional(),
    course_name: z.string().trim().max(140).nullable().optional(),
    degree_type: z.string().trim().max(80).nullable().optional(),
    department: z.string().trim().max(120).nullable().optional(),
    course_duration_years: optionalNullableInt(1, 8, "Course duration"),
    current_academic_year: optionalNullableInt(1, 8, "Current academic year"),
    expected_graduation_year: optionalNullableInt(2000, 2100, "Expected graduation year"),
    skills: z.array(z.string().trim().min(1).max(60)).max(30).optional(),
    interests: z.array(z.string().trim().min(1).max(60)).max(30).optional(),
    career_goals: z.string().trim().max(1500).nullable().optional(),
  })
  .refine((obj) => Object.keys(obj).length > 0, {
    message: "At least one permitted profile field must be provided.",
  });

const skillGapActionSchema = z.object({
  target_role: z.string().trim().min(2).max(160),
});

const addLearningActionSchema = z.object({
  title: z.string().trim().min(2).max(180),
  topic: z.string().trim().max(120).optional().nullable(),
  external_url: z
    .string()
    .trim()
    .url()
    .refine((u) => /^https?:\/\//i.test(u))
    .optional()
    .nullable(),
});

const createProjectActionSchema = z.object({
  title: z.string().trim().min(1).max(160),
  short_summary: z.string().trim().max(400).optional().nullable(),
  category: z.string().trim().max(80).optional(),
  tech_stack: z.array(z.string().trim().min(1).max(60)).max(20).optional(),
});

const analyzeGitHubRepoActionSchema = z.object({
  repo_name: z.string().trim().min(1).max(200).optional(),
});

const updatePortfolioActionSchema = z
  .object({
    headline: z.string().trim().max(180).optional(),
    bio: z.string().trim().max(2000).optional(),
    is_public: z.boolean().optional(),
  })
  .refine((o) => Object.keys(o).length > 0, {
    message: "Specify at least one portfolio field to update.",
  });

function formatFieldValueForSpeech(key: string, value: unknown): string {
  const label = key.replaceAll("_", " ");
  if (Array.isArray(value)) {
    return value.length > 0 ? `${label} to ${value.join(", ")}` : `${label} to empty`;
  }
  if (value === null || value === "") {
    return `cleared ${label}`;
  }
  return `${label} to ${String(value)}`;
}

function makeNavAction(
  name: JarvisActionName,
  description: string,
  navigateTo: string,
  spokenSummary: string
): RegisteredJarvisAction {
  return {
    name,
    description,
    inputSchema: emptySchema,
    requiresAuth: true,
    requiresConfirmation: false,
    async execute() {
      return {
        success: true,
        action: name,
        spokenSummary,
        verified: true,
        navigateTo,
      };
    },
  };
}

export const JARVIS_ACTION_REGISTRY: Record<JarvisActionName, RegisteredJarvisAction> = {
  // --- Navigation ---
  navigate_dashboard: makeNavAction(
    "navigate_dashboard",
    "Navigate the student to the main STUDENT 360 Dashboard.",
    "/dashboard",
    "Opening your dashboard now."
  ),
  navigate_profile: makeNavAction(
    "navigate_profile",
    "Navigate the student to My Profile.",
    "/profile",
    "Opening your profile now."
  ),
  navigate_settings: makeNavAction(
    "navigate_settings",
    "Navigate the student to Account Settings & Security.",
    "/settings",
    "Opening your settings now."
  ),
  navigate_resume: makeNavAction(
    "navigate_resume",
    "Navigate to the Resume & Career workspace.",
    "/modules/resume-career",
    "Opening your resume now."
  ),
  open_resume_upload: makeNavAction(
    "open_resume_upload",
    "Open the actual PDF/DOCX resume upload interface directly.",
    "/modules/resume-career?action=upload",
    "Opening the resume upload interface now."
  ),
  open_resume_create: makeNavAction(
    "open_resume_create",
    "Open the guided New Resume creation interface directly.",
    "/modules/resume-career?action=create",
    "Opening the new resume builder now."
  ),
  open_resume_analyzer: makeNavAction(
    "open_resume_analyzer",
    "Open the AI Resume Analyzer tab directly.",
    "/modules/resume-career?tab=analyzer",
    "Opening your AI Resume Analyzer now."
  ),
  open_skill_gaps: makeNavAction(
    "open_skill_gaps",
    "Open the Skill Gap Analysis tab directly.",
    "/modules/resume-career?tab=gaps",
    "Opening Skill Gap Analysis now."
  ),
  navigate_learning: makeNavAction(
    "navigate_learning",
    "Navigate to the Learning Hub workspace (roadmaps, progress, verified resources).",
    "/modules/learning",
    "Opening your Learning Hub."
  ),
  navigate_projects: makeNavAction(
    "navigate_projects",
    "Navigate to the Projects & Portfolio workspace.",
    "/modules/projects",
    "Opening your Projects workspace."
  ),
  navigate_portfolio: makeNavAction(
    "navigate_portfolio",
    "Navigate to the Portfolio Builder tab.",
    "/modules/projects?tab=portfolio",
    "Opening your Portfolio Builder."
  ),
  navigate_productivity: makeNavAction(
    "navigate_productivity",
    "Navigate to the Productivity workspace (tasks, deadlines, schedule, focus timer).",
    "/modules/productivity",
    "Opening your Productivity workspace."
  ),

  // --- Profile ---
  get_profile: {
    name: "get_profile",
    description: "Retrieve the authenticated student's saved profile details from Supabase.",
    inputSchema: emptySchema,
    requiresAuth: true,
    requiresConfirmation: false,
    async execute(_params, ctx) {
      const ensured = await ensureStudentProfileRow(ctx.supabase, {
        id: ctx.userId,
        email: ctx.userEmail,
        user_metadata: ctx.userMetadata ?? {},
      });
      if (!ensured.profile) {
        return {
          success: false,
          action: "get_profile",
          spokenSummary: "I could not retrieve your profile details from Supabase right now.",
          verified: false,
          error: ensured.error ?? "Profile not found",
        };
      }
      const profile = ensured.profile as Partial<StudentProfile>;
      const parts: string[] = [];
      parts.push(`Your profile is registered under ${profile.full_name ?? "your name"}.`);
      if (profile.course_name && profile.college_name) {
        parts.push(`You are studying ${profile.course_name} at ${profile.college_name}.`);
      } else if (profile.college_name) {
        parts.push(`Your college is listed as ${profile.college_name}.`);
      }
      if (profile.current_academic_year) {
        parts.push(
          profile.course_duration_years
            ? `You are in year ${profile.current_academic_year} of ${profile.course_duration_years}.`
            : `You are in academic year ${profile.current_academic_year}.`
        );
      }
      if (profile.skills && profile.skills.length > 0) {
        parts.push(`Your skills include ${profile.skills.slice(0, 4).join(", ")}.`);
      }
      return {
        success: true,
        action: "get_profile",
        spokenSummary: parts.join(" "),
        verified: true,
        data: { profile },
      };
    },
  },

  update_profile: {
    name: "update_profile",
    description: "Update permitted fields on the student's profile. Requires confirmation.",
    inputSchema: updateProfileActionSchema,
    requiresAuth: true,
    requiresConfirmation: true,
    async execute(rawParams, ctx) {
      const parsed = profileUpdateSchema.safeParse(rawParams);
      if (!parsed.success) {
        return {
          success: false,
          action: "update_profile",
          spokenSummary: parsed.error.issues[0]?.message ?? "Those details failed validation.",
          verified: false,
          error: parsed.error.issues[0]?.message,
        };
      }
      const ensured = await ensureStudentProfileRow(ctx.supabase, {
        id: ctx.userId,
        email: ctx.userEmail,
        user_metadata: ctx.userMetadata ?? {},
      });
      if (!ensured.profile) {
        return {
          success: false,
          action: "update_profile",
          spokenSummary: "I could not access your profile record in Supabase.",
          verified: false,
          error: ensured.error ?? "Missing profile",
        };
      }
      const nextYear = parsed.data.current_academic_year ?? ensured.profile.current_academic_year;
      const nextDur = parsed.data.course_duration_years ?? ensured.profile.course_duration_years;
      if (nextYear != null && nextDur != null && nextYear > nextDur) {
        const msg = `Current academic year (${nextYear}) cannot exceed your course duration of ${nextDur} years.`;
        return { success: false, action: "update_profile", spokenSummary: msg, verified: false, error: msg };
      }

      const { error: updateError } = await ctx.supabase
        .from("student_profiles")
        .update(parsed.data)
        .eq("id", ctx.userId);
      if (updateError) {
        return {
          success: false,
          action: "update_profile",
          spokenSummary: formatProfileDatabaseError(updateError),
          verified: false,
          error: updateError.message,
        };
      }

      const { data: verifiedRow, error: verifyError } = await ctx.supabase
        .from("student_profiles")
        .select("*")
        .eq("id", ctx.userId)
        .single();
      if (verifyError || !verifiedRow) {
        return {
          success: false,
          action: "update_profile",
          spokenSummary: "The update was sent, though I could not verify it in Supabase.",
          verified: false,
        };
      }

      const mismatches = verifyProfileFieldsMatch(
        parsed.data as Record<string, unknown>,
        verifiedRow as Record<string, unknown>
      );
      if (mismatches.length > 0) {
        return {
          success: false,
          action: "update_profile",
          spokenSummary: "The saved profile values did not match when I verified them.",
          verified: false,
        };
      }

      const descriptions = Object.entries(parsed.data).map(([k, v]) =>
        formatFieldValueForSpeech(k, v)
      );
      return {
        success: true,
        action: "update_profile",
        spokenSummary: `Done. I have updated your ${descriptions.join(", ")} and verified it in your profile.`,
        verified: true,
        data: { profile: verifiedRow },
      };
    },
  },

  // --- Resume & Career ---
  analyze_resume: {
    name: "analyze_resume",
    description: "Run a real Gemini AI evaluation on the student's primary saved resume.",
    inputSchema: emptySchema,
    requiresAuth: true,
    requiresConfirmation: false,
    async execute(_params, ctx) {
      const { data: resume } = await ctx.supabase
        .from("resumes")
        .select("id, title, content")
        .eq("user_id", ctx.userId)
        .order("is_primary", { ascending: false })
        .order("updated_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (!resume) {
        return {
          success: false,
          action: "analyze_resume",
          spokenSummary:
            "You do not have a saved resume yet. I am opening Resume and Career so you can create one first.",
          verified: false,
          navigateTo: "/modules/resume-career",
        };
      }

      const resumeContent = resume.content as ResumeContent;
      const plainText = resumeContentToPlainText(resumeContent);
      if (plainText.length < 25) {
        return {
          success: false,
          action: "analyze_resume",
          spokenSummary: "Your resume needs a bit more detail before I can evaluate it accurately.",
          verified: false,
          navigateTo: "/modules/resume-career?tab=analyzer",
        };
      }

      const localAudit = auditResumeLocally(resumeContent);
      let overallScore = localAudit.overall_score;
      let summary = localAudit.summary;
      let recommendations = localAudit.recommendations;
      let modelUsed = "local-deterministic";
      let fallbackNote = "";

      try {
        const schema = z.object({
          overall_score: z.number().int().min(0).max(100),
          summary: z.string(),
          recommendations: z.array(z.string()),
        });
        const { data: analysis, model } = await generateStructuredJson({
          maxOutputTokens: 350,
          systemInstruction:
            "Evaluate ONLY the actual student resume below. Never fabricate qualifications. Return JSON with overall_score (0-100), concise summary, and 1-3 actionable recommendations.",
          prompt: `Resume "${resume.title}":\n${plainText.slice(0, 6000)}`,
          schema,
        });
        overallScore = analysis.overall_score;
        summary = analysis.summary;
        recommendations = analysis.recommendations;
        modelUsed = model;
      } catch {
        fallbackNote = " Using local completeness scoring since Gemini is currently unavailable.";
      }

      await ctx.supabase.from("resume_analyses").insert({
        user_id: ctx.userId,
        resume_id: resume.id,
        overall_score: overallScore,
        summary,
        recommendations,
        model_used: modelUsed,
      });

      const topTip = recommendations[0] ? ` Top recommendation: ${recommendations[0]}` : "";
      return {
        success: true,
        action: "analyze_resume",
        spokenSummary: `I analyzed your resume, "${resume.title}". It scored ${overallScore} out of 100.${topTip}${fallbackNote}`,
        verified: true,
        navigateTo: "/modules/resume-career?tab=analyzer",
      };
    },
  },

  analyze_skill_gaps: {
    name: "analyze_skill_gaps",
    description: "Analyze skill gaps for a target career role against the student's verified profile and resume.",
    inputSchema: skillGapActionSchema,
    requiresAuth: true,
    requiresConfirmation: false,
    async execute(rawParams, ctx) {
      const { target_role } = rawParams as z.infer<typeof skillGapActionSchema>;
      const [ensured, resumeRes, catalogRes] = await Promise.all([
        ensureStudentProfileRow(ctx.supabase, {
          id: ctx.userId,
          email: ctx.userEmail,
          user_metadata: ctx.userMetadata ?? {},
        }),
        ctx.supabase
          .from("resumes")
          .select("id, content")
          .eq("user_id", ctx.userId)
          .order("is_primary", { ascending: false })
          .order("updated_at", { ascending: false })
          .limit(1)
          .maybeSingle(),
        ctx.supabase
          .from("learning_resources")
          .select("title, skill_tags, external_url")
          .is("user_id", null)
          .limit(20),
      ]);
      const skills = ensured.profile?.skills ?? [];
      const resumeContent = (resumeRes.data?.content as ResumeContent | null) ?? null;

      const localGap = computeSkillGapLocally(
        resumeContent,
        skills,
        target_role,
        (catalogRes.data ?? []) as { title: string; skill_tags: string[]; external_url: string }[]
      );

      if (localGap.needs_clarification) {
        return {
          success: false,
          action: "analyze_skill_gaps",
          spokenSummary: localGap.clarification_reason ?? "Please specify a supported role or paste a job description in Skill Gap Analysis.",
          verified: false,
          navigateTo: "/modules/resume-career?tab=gaps",
        };
      }

      await ctx.supabase.from("skill_gap_analyses").insert({
        user_id: ctx.userId,
        resume_id: resumeRes.data?.id ?? null,
        target_role,
        required_skills: localGap.required_skills,
        current_skills: localGap.current_skills,
        strengths: localGap.strengths,
        skill_gaps: localGap.skill_gaps,
        recommended_resources: localGap.recommended_resources,
        recommended_projects: localGap.recommended_projects,
        model_used: "local-deterministic",
      });

      const gapsSpoken =
        localGap.skill_gaps.length > 0
          ? `Key skill gaps to focus on include ${localGap.skill_gaps.slice(0, 4).join(", ")}.`
          : "Your current listed skills cover the core requirements well.";
      return {
        success: true,
        action: "analyze_skill_gaps",
        spokenSummary: `I saved your skill gap analysis for ${localGap.matched_role ?? target_role}. ${gapsSpoken}`,
        verified: true,
        navigateTo: "/modules/resume-career?tab=gaps",
      };
    },
  },

  // --- Learning Hub ---
  get_learning_progress: {
    name: "get_learning_progress",
    description: "Retrieve the student's real learning progress and active goals from Supabase.",
    inputSchema: emptySchema,
    requiresAuth: true,
    requiresConfirmation: false,
    async execute(_params, ctx) {
      const [progRes, goalsRes] = await Promise.all([
        ctx.supabase.from("learning_progress").select("status, progress_percent").eq("user_id", ctx.userId),
        ctx.supabase.from("learning_goals").select("status").eq("user_id", ctx.userId),
      ]);
      if (progRes.error) {
        return {
          success: false,
          action: "get_learning_progress",
          spokenSummary: "I could not read your learning progress yet. Ensure the Phase 2 migration is applied.",
          verified: false,
        };
      }
      const items = progRes.data ?? [];
      const done = items.filter((i) => i.status === "completed").length;
      const active = items.filter((i) => i.status === "in_progress").length;
      const avg = items.length > 0 ? Math.round(items.reduce((s, i) => s + Number(i.progress_percent ?? 0), 0) / items.length) : 0;
      const activeGoals = (goalsRes.data ?? []).filter((g) => g.status === "active").length;

      return {
        success: true,
        action: "get_learning_progress",
        spokenSummary:
          items.length === 0
            ? "You have no items in your learning plan yet. Open the Learning Hub to add verified resources."
            : `You have ${items.length} learning items: ${done} completed, ${active} in progress, averaging ${avg} percent completion, with ${activeGoals} active goals.`,
        verified: true,
        navigateTo: "/modules/learning",
      };
    },
  },

  recommend_next_learning: {
    name: "recommend_next_learning",
    description: "Suggest what the student should learn next using verified catalog resources and profile gaps.",
    inputSchema: emptySchema,
    requiresAuth: true,
    requiresConfirmation: false,
    async execute(_params, ctx) {
      const ensured = await ensureStudentProfileRow(ctx.supabase, {
        id: ctx.userId,
        email: ctx.userEmail,
        user_metadata: ctx.userMetadata ?? {},
      });
      const { data: catalog } = await ctx.supabase
        .from("learning_resources")
        .select("title, provider, difficulty, skill_tags")
        .is("user_id", null)
        .limit(20);
      if (!catalog || catalog.length === 0) {
        return {
          success: false,
          action: "recommend_next_learning",
          spokenSummary: "No verified learning catalog resources are loaded yet.",
          verified: false,
        };
      }
      try {
        const schema = z.object({ spoken_advice: z.string().min(5).max(300) });
        const { data } = await generateStructuredJson({
          systemInstruction:
            "Recommend 1 or 2 exact resources from the catalog below in 1-2 concise British English sentences. Never invent courses.",
          prompt: `Skills: ${(ensured.profile?.skills ?? []).join(", ")}\nGoals: ${ensured.profile?.career_goals ?? ""}\nCatalog:\n${catalog.map((r) => `- ${r.title} (${r.provider}, ${r.difficulty})`).join("\n")}`,
          schema,
        });
        return {
          success: true,
          action: "recommend_next_learning",
          spokenSummary: data.spoken_advice,
          verified: true,
          navigateTo: "/modules/learning",
        };
      } catch (e) {
        return {
          success: false,
          action: "recommend_next_learning",
          spokenSummary: e instanceof GeminiStructuredError ? e.userMessage : "Could not generate a recommendation right now.",
          verified: false,
        };
      }
    },
  },

  add_learning_resource: {
    name: "add_learning_resource",
    description: "Add a topic or external resource to the student's learning plan. Requires confirmation.",
    inputSchema: addLearningActionSchema,
    requiresAuth: true,
    requiresConfirmation: true,
    async execute(rawParams, ctx) {
      const p = rawParams as z.infer<typeof addLearningActionSchema>;
      const { data, error } = await ctx.supabase
        .from("learning_progress")
        .insert({
          user_id: ctx.userId,
          title: p.title,
          topic: p.topic ?? null,
          external_url: p.external_url ?? null,
          status: "planned",
          progress_percent: 0,
        })
        .select("id, title")
        .single();
      if (error || !data) {
        return {
          success: false,
          action: "add_learning_resource",
          spokenSummary: "I could not add that item to your learning plan right now.",
          verified: false,
        };
      }
      return {
        success: true,
        action: "add_learning_resource",
        spokenSummary: `Done. I have added "${data.title}" to your learning plan and verified it.`,
        verified: true,
        navigateTo: "/modules/learning",
      };
    },
  },

  // --- Projects, GitHub & Portfolio ---
  create_project: {
    name: "create_project",
    description: "Create a new project in the student's Supabase projects table. Requires confirmation.",
    inputSchema: createProjectActionSchema,
    requiresAuth: true,
    requiresConfirmation: true,
    async execute(rawParams, ctx) {
      const p = rawParams as z.infer<typeof createProjectActionSchema>;
      const { data: inserted, error } = await ctx.supabase
        .from("student_projects")
        .insert({
          user_id: ctx.userId,
          title: p.title,
          short_summary: p.short_summary ?? null,
          category: p.category ?? "Web Application",
          tech_stack: p.tech_stack ?? [],
          status: "in_progress",
          publication_status: "draft",
          show_in_portfolio: false,
        })
        .select("id, title")
        .single();
      if (error || !inserted) {
        return {
          success: false,
          action: "create_project",
          spokenSummary: "I could not save that project to Supabase right now.",
          verified: false,
        };
      }
      const { data: check } = await ctx.supabase
        .from("student_projects")
        .select("id, title")
        .eq("id", inserted.id)
        .eq("user_id", ctx.userId)
        .single();
      if (!check) {
        return {
          success: false,
          action: "create_project",
          spokenSummary: "The project request was sent, though I could not verify it.",
          verified: false,
        };
      }
      return {
        success: true,
        action: "create_project",
        spokenSummary: `Done. I have created and verified your project, "${check.title}".`,
        verified: true,
        navigateTo: "/modules/projects",
      };
    },
  },

  list_github_repos: {
    name: "list_github_repos",
    description: "Retrieve the student's real GitHub repositories via the connected OAuth account.",
    inputSchema: emptySchema,
    requiresAuth: true,
    requiresConfirmation: false,
    async execute(_params, ctx) {
      if (!isGitHubOAuthConfigured()) {
        return {
          success: false,
          action: "list_github_repos",
          spokenSummary:
            "GitHub OAuth is not configured on the server yet. Opening Projects so you can review the setup requirements.",
          verified: false,
          navigateTo: "/modules/projects?tab=github",
        };
      }
      const token = await getDecryptedGitHubToken(ctx.userId);
      if (!token) {
        return {
          success: false,
          action: "list_github_repos",
          spokenSummary:
            "Your GitHub account is not connected yet. Opening the GitHub tab so you can authorize access securely.",
          verified: false,
          navigateTo: "/modules/projects?tab=github",
        };
      }
      const reposRes = await githubFetch<GitHubApiRepo[]>("/user/repos?sort=updated&per_page=10", token);
      if (!reposRes.ok) {
        return { success: false, action: "list_github_repos", spokenSummary: reposRes.error, verified: false };
      }
      const names = reposRes.data.slice(0, 5).map((r) => r.name);
      return {
        success: true,
        action: "list_github_repos",
        spokenSummary:
          names.length === 0
            ? "I connected to GitHub, but found no repositories on your account."
            : `I found ${reposRes.data.length} recent repositories, including ${names.join(", ")}.`,
        verified: true,
        navigateTo: "/modules/projects?tab=github",
      };
    },
  },

  analyze_github_repo: {
    name: "analyze_github_repo",
    description: "Analyze one of the student's selected GitHub repositories using real metadata and Gemini.",
    inputSchema: analyzeGitHubRepoActionSchema,
    requiresAuth: true,
    requiresConfirmation: false,
    async execute(rawParams, ctx) {
      const { repo_name } = rawParams as z.infer<typeof analyzeGitHubRepoActionSchema>;
      const { data: repos } = await ctx.supabase
        .from("github_selected_repos")
        .select("*")
        .eq("user_id", ctx.userId)
        .order("updated_at", { ascending: false });

      if (!repos || repos.length === 0) {
        return {
          success: false,
          action: "analyze_github_repo",
          spokenSummary:
            "You have not selected any GitHub repositories yet. Opening the GitHub tab so you can choose one.",
          verified: false,
          navigateTo: "/modules/projects?tab=github",
        };
      }

      const target = repo_name
        ? repos.find(
            (r) =>
              r.name.toLowerCase().includes(repo_name.toLowerCase()) ||
              r.full_name.toLowerCase().includes(repo_name.toLowerCase())
          )
        : repos[0];

      if (!target) {
        return {
          success: false,
          action: "analyze_github_repo",
          spokenSummary: `I could not find a selected repository matching "${repo_name}".`,
          verified: false,
        };
      }

      const token = await getDecryptedGitHubToken(ctx.userId);
      if (!token) {
        return {
          success: false,
          action: "analyze_github_repo",
          spokenSummary: "Please reconnect GitHub before running repository analysis.",
          verified: false,
          navigateTo: "/modules/projects?tab=github",
        };
      }

      const langsRes = await githubFetch<Record<string, number>>(`/repos/${target.full_name}/languages`, token);
      const languages = langsRes.ok ? Object.keys(langsRes.data) : [];
      try {
        const schema = z.object({ summary: z.string().min(10).max(500) });
        const { data } = await generateStructuredJson({
          systemInstruction:
            "Write a factual 1-2 sentence portfolio summary using strictly the provided repo metadata.",
          prompt: `Repo: ${target.full_name}\nDesc: ${target.description ?? "(none)"}\nLanguages: ${languages.join(", ")}`,
          schema,
        });
        await ctx.supabase
          .from("github_selected_repos")
          .update({ ai_summary: data.summary, analyzed_at: new Date().toISOString() })
          .eq("id", target.id)
          .eq("user_id", ctx.userId);
        return {
          success: true,
          action: "analyze_github_repo",
          spokenSummary: `Analysis complete for ${target.name}. ${data.summary}`,
          verified: true,
          navigateTo: "/modules/projects?tab=github",
        };
      } catch (e) {
        return {
          success: false,
          action: "analyze_github_repo",
          spokenSummary: e instanceof GeminiStructuredError ? e.userMessage : "Repository analysis failed.",
          verified: false,
        };
      }
    },
  },

  update_portfolio: {
    name: "update_portfolio",
    description: "Update portfolio headline, bio, or public visibility. Requires confirmation before saving or publishing.",
    inputSchema: updatePortfolioActionSchema,
    requiresAuth: true,
    requiresConfirmation: true,
    async execute(rawParams, ctx) {
      const p = rawParams as z.infer<typeof updatePortfolioActionSchema>;
      const { data: existing } = await ctx.supabase
        .from("portfolio_settings")
        .select("slug")
        .eq("user_id", ctx.userId)
        .maybeSingle();
      const slug =
        existing?.slug ??
        `${(ctx.userEmail?.split("@")[0] ?? "student").toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 20)}-${ctx.userId.replace(/-/g, "").slice(0, 6)}`;

      const { data, error } = await ctx.supabase
        .from("portfolio_settings")
        .upsert({ user_id: ctx.userId, slug, ...p }, { onConflict: "user_id" })
        .select("slug, is_public")
        .single();
      if (error || !data) {
        return {
          success: false,
          action: "update_portfolio",
          spokenSummary: "I could not update your portfolio settings in Supabase.",
          verified: false,
        };
      }
      return {
        success: true,
        action: "update_portfolio",
        spokenSummary: `Done. Your portfolio settings have been updated and verified. Visibility is currently ${data.is_public ? "public" : "private"}.`,
        verified: true,
        navigateTo: "/modules/projects?tab=portfolio",
      };
    },
  },

  // --- Productivity ---
  create_task: {
    name: "create_task",
    description: "Create a new personal task in Supabase. Requires confirmation.",
    inputSchema: taskCreateSchema,
    requiresAuth: true,
    requiresConfirmation: true,
    async execute(rawParams, ctx) {
      const params = rawParams as z.infer<typeof taskCreateSchema>;
      const requestId = params.client_request_id ?? ctx.clientRequestId ?? null;
      if (requestId) {
        const { data: existing } = await ctx.supabase
          .from("tasks")
          .select("id, title, due_date, status")
          .eq("user_id", ctx.userId)
          .eq("client_request_id", requestId)
          .maybeSingle();
        if (existing) {
          const task = existing as StudentTask;
          return {
            success: true,
            action: "create_task",
            spokenSummary: `That task, "${task.title}", is already saved and verified.`,
            verified: true,
            data: { task, deduplicated: true },
          };
        }
      }

      const { data: inserted, error: insertError } = await ctx.supabase
        .from("tasks")
        .insert({
          user_id: ctx.userId,
          title: params.title,
          description: params.description ?? null,
          due_date: params.due_date ?? null,
          status: "pending",
          client_request_id: requestId,
        })
        .select("id, title, due_date, status")
        .single();

      if (insertError || !inserted) {
        return {
          success: false,
          action: "create_task",
          spokenSummary: "I could not save that task to Supabase right now.",
          verified: false,
          error: insertError?.message,
        };
      }

      const { data: verifiedRow, error: verifyError } = await ctx.supabase
        .from("tasks")
        .select("id, title, due_date, status")
        .eq("id", inserted.id)
        .eq("user_id", ctx.userId)
        .single();

      if (verifyError || !verifiedRow || verifiedRow.title !== params.title) {
        return {
          success: false,
          action: "create_task",
          spokenSummary: "The task request was sent, though I could not verify it in Supabase.",
          verified: false,
        };
      }

      const dueNote = verifiedRow.due_date ? ` due on ${verifiedRow.due_date}` : "";
      return {
        success: true,
        action: "create_task",
        spokenSummary: `Done. I have saved and verified your task, "${verifiedRow.title}"${dueNote}.`,
        verified: true,
        data: { task: verifiedRow },
      };
    },
  },

  get_pending_tasks: {
    name: "get_pending_tasks",
    description: "List the student's real pending or in-progress tasks.",
    inputSchema: emptySchema,
    requiresAuth: true,
    requiresConfirmation: false,
    async execute(_params, ctx) {
      const { data, error } = await ctx.supabase
        .from("tasks")
        .select("title, status, due_date")
        .eq("user_id", ctx.userId)
        .neq("status", "completed")
        .order("due_date", { ascending: true, nullsFirst: false })
        .limit(10);
      if (error) {
        return { success: false, action: "get_pending_tasks", spokenSummary: "I could not load your tasks right now.", verified: false };
      }
      const rows = data ?? [];
      if (rows.length === 0) {
        return { success: true, action: "get_pending_tasks", spokenSummary: "You have no pending tasks right now.", verified: true };
      }
      const sample = rows.slice(0, 4).map((t) => t.title).join(", ");
      return {
        success: true,
        action: "get_pending_tasks",
        spokenSummary: `You have ${rows.length} open tasks. Top items: ${sample}.`,
        verified: true,
        navigateTo: "/modules/productivity",
      };
    },
  },

  get_upcoming_deadlines: {
    name: "get_upcoming_deadlines",
    description: "Report overdue and upcoming dated task deadlines.",
    inputSchema: emptySchema,
    requiresAuth: true,
    requiresConfirmation: false,
    async execute(_params, ctx) {
      const todayIso = new Date().toISOString().slice(0, 10);
      const { data, error } = await ctx.supabase
        .from("tasks")
        .select("title, due_date, status")
        .eq("user_id", ctx.userId)
        .neq("status", "completed")
        .not("due_date", "is", null)
        .order("due_date", { ascending: true })
        .limit(10);
      if (error) {
        return { success: false, action: "get_upcoming_deadlines", spokenSummary: "Could not read your deadlines right now.", verified: false };
      }
      const rows = data ?? [];
      if (rows.length === 0) {
        return { success: true, action: "get_upcoming_deadlines", spokenSummary: "You have no upcoming dated deadlines.", verified: true };
      }
      const overdue = rows.filter((r) => r.due_date && r.due_date < todayIso).length;
      const next = rows[0]!;
      return {
        success: true,
        action: "get_upcoming_deadlines",
        spokenSummary:
          overdue > 0
            ? `You have ${overdue} overdue deadline${overdue === 1 ? "" : "s"} and ${rows.length} dated tasks in total. Next up is "${next.title}" due ${next.due_date}.`
            : `Your next deadline is "${next.title}" due ${next.due_date}, with ${rows.length} upcoming in total.`,
        verified: true,
        navigateTo: "/modules/productivity?tab=deadlines",
      };
    },
  },

  start_focus_session: makeNavAction(
    "start_focus_session",
    "Navigate to the Productivity Focus Timer and start a live focus session.",
    "/modules/productivity?tab=focus&autostart=1",
    "Opening your focus timer and starting the session now."
  ),

  get_productivity_progress: {
    name: "get_productivity_progress",
    description: "Report actual completed tasks and recorded focus minutes.",
    inputSchema: emptySchema,
    requiresAuth: true,
    requiresConfirmation: false,
    async execute(_params, ctx) {
      const [tasksRes, focusRes] = await Promise.all([
        ctx.supabase.from("tasks").select("status").eq("user_id", ctx.userId),
        ctx.supabase.from("focus_sessions").select("actual_seconds, status").eq("user_id", ctx.userId),
      ]);
      const tasks = tasksRes.data ?? [];
      const done = tasks.filter((t) => t.status === "completed").length;
      const open = tasks.length - done;
      const focusMins = Math.round(
        (focusRes.data ?? [])
          .filter((s) => s.status === "completed")
          .reduce((sum, s) => sum + Number(s.actual_seconds ?? 0), 0) / 60
      );
      return {
        success: true,
        action: "get_productivity_progress",
        spokenSummary: `You have completed ${done} tasks with ${open} remaining, and recorded ${focusMins} minutes of focused work.`,
        verified: true,
        navigateTo: "/modules/productivity?tab=focus",
      };
    },
  },

  // --- Phase 3: Scholarships, Opportunities, Research & Higher Education ---
  navigate_scholarships: makeNavAction(
    "navigate_scholarships",
    "Navigate to Scholarships & Government Schemes discovery and tracker.",
    "/modules/scholarships",
    "Opening Scholarships and Government Schemes."
  ),

  get_eligible_scholarships: {
    name: "get_eligible_scholarships",
    description: "Check which saved official scholarships match the student's verified profile criteria.",
    inputSchema: emptySchema,
    requiresAuth: true,
    requiresConfirmation: false,
    async execute(_params, ctx) {
      const [ensured, schRes] = await Promise.all([
        ensureStudentProfileRow(ctx.supabase, {
          id: ctx.userId,
          email: ctx.userEmail,
          user_metadata: ctx.userMetadata ?? {},
        }),
        ctx.supabase
          .from("scholarships")
          .select("name, study_level, eligible_degrees, eligible_departments, eligible_years, requires_income_check, requires_category_check, min_gpa_percent")
          .or(`user_id.is.null,user_id.eq.${ctx.userId}`)
          .limit(30),
      ]);
      if (schRes.error || !ensured.profile) {
        return {
          success: false,
          action: "get_eligible_scholarships",
          spokenSummary: "I could not read scholarships right now. Ensure Phase 3 migration 0007 is applied.",
          verified: false,
        };
      }
      const rows = schRes.data ?? [];
      const eligible = rows.filter(
        (s) => evaluateScholarshipEligibility(ensured.profile!, s).status === "eligible"
      );
      const potential = rows.filter(
        (s) => evaluateScholarshipEligibility(ensured.profile!, s).status === "potentially_eligible"
      );
      return {
        success: true,
        action: "get_eligible_scholarships",
        spokenSummary: `I found ${eligible.length} scholarship${eligible.length === 1 ? "" : "s"} meeting your listed profile criteria and ${potential.length} potentially eligible requiring verification on official portals.`,
        verified: true,
        navigateTo: "/modules/scholarships",
      };
    },
  },

  navigate_opportunities: makeNavAction(
    "navigate_opportunities",
    "Navigate to the Opportunities workspace (internships, jobs, hackathons, competitions).",
    "/modules/opportunities",
    "Opening Opportunities."
  ),

  find_matching_opportunities: {
    name: "find_matching_opportunities",
    description: "Open Opportunities filtered optionally by type (internship, hackathon, job, competition).",
    inputSchema: z.object({
      opportunity_type: z
        .enum(["internship", "job", "hackathon", "fellowship", "competition", "student_programme", "industry_challenge"])
        .optional(),
      tab: z.enum(["discover", "saved"]).optional(),
    }),
    requiresAuth: true,
    requiresConfirmation: false,
    async execute(rawParams) {
      const p = rawParams as { opportunity_type?: string; tab?: string };
      const qs = new URLSearchParams();
      if (p.opportunity_type) qs.set("type", p.opportunity_type);
      if (p.tab) qs.set("tab", p.tab);
      const dest = qs.toString() ? `/modules/opportunities?${qs.toString()}` : "/modules/opportunities";
      return {
        success: true,
        action: "find_matching_opportunities",
        spokenSummary: p.tab === "saved"
          ? "Opening your saved opportunities tracker."
          : p.opportunity_type
          ? `Opening ${p.opportunity_type.replaceAll("_", " ")} listings.`
          : "Opening Opportunities matched against your profile and resume skills.",
        verified: true,
        navigateTo: dest,
      };
    },
  },

  navigate_research: makeNavAction(
    "navigate_research",
    "Navigate to the Research & Innovation workspace.",
    "/modules/research",
    "Opening your Research workspace."
  ),

  search_research_papers: {
    name: "search_research_papers",
    description: "Open Research & Innovation pre-filled with a topic query for OpenAlex, Crossref, and arXiv.",
    inputSchema: z.object({
      query: z.string().trim().min(2).max(160),
    }),
    requiresAuth: true,
    requiresConfirmation: false,
    async execute(rawParams) {
      const { query } = rawParams as { query: string };
      return {
        success: true,
        action: "search_research_papers",
        spokenSummary: `Opening scholarly search for ${query}.`,
        verified: true,
        navigateTo: `/modules/research?q=${encodeURIComponent(query)}`,
      };
    },
  },

  open_higher_education: {
    name: "open_higher_education",
    description: "Open Higher Education ONLY if the authenticated student is verified in their final academic year.",
    inputSchema: emptySchema,
    requiresAuth: true,
    requiresConfirmation: false,
    async execute(_params, ctx) {
      const ensured = await ensureStudentProfileRow(ctx.supabase, {
        id: ctx.userId,
        email: ctx.userEmail,
        user_metadata: ctx.userMetadata ?? {},
      });
      const elig = checkHigherEducationEligibility(ensured.profile);
      if (!elig.unlocked) {
        return {
          success: false,
          action: "open_higher_education",
          spokenSummary: `Higher Education is currently locked. ${elig.reason}`,
          verified: true,
          navigateTo: "/modules/higher-education",
        };
      }
      return {
        success: true,
        action: "open_higher_education",
        spokenSummary: `Opening Higher Education. Verified final-year access granted for Year ${elig.currentAcademicYear} of ${elig.courseDurationYears}.`,
        verified: true,
        navigateTo: "/modules/higher-education",
      };
    },
  },

  get_higher_ed_deadlines: {
    name: "get_higher_ed_deadlines",
    description: "Report tracked Higher Education application deadlines (strictly final-year gated).",
    inputSchema: emptySchema,
    requiresAuth: true,
    requiresConfirmation: false,
    async execute(_params, ctx) {
      const ensured = await ensureStudentProfileRow(ctx.supabase, {
        id: ctx.userId,
        email: ctx.userEmail,
        user_metadata: ctx.userMetadata ?? {},
      });
      const elig = checkHigherEducationEligibility(ensured.profile);
      if (!elig.unlocked) {
        return {
          success: false,
          action: "get_higher_ed_deadlines",
          spokenSummary: `Higher Education is locked. ${elig.reason}`,
          verified: true,
        };
      }
      const { data, error } = await ctx.supabase
        .from("higher_ed_applications")
        .select("deadline_date, status, program:higher_ed_programs(name)")
        .eq("user_id", ctx.userId)
        .not("deadline_date", "is", null)
        .order("deadline_date", { ascending: true })
        .limit(5);
      if (error) {
        return {
          success: false,
          action: "get_higher_ed_deadlines",
          spokenSummary: "I could not read your Higher Education deadlines right now.",
          verified: false,
        };
      }
      const rows = data ?? [];
      if (rows.length === 0) {
        return {
          success: true,
          action: "get_higher_ed_deadlines",
          spokenSummary: "You have no dated university or entrance exam deadlines saved yet.",
          verified: true,
          navigateTo: "/modules/higher-education",
        };
      }
      const next = rows[0] as { deadline_date: string; program?: { name?: string } | { name?: string }[] | null };
      const progName = Array.isArray(next.program) ? next.program[0]?.name : next.program?.name;
      return {
        success: true,
        action: "get_higher_ed_deadlines",
        spokenSummary: `You have ${rows.length} dated Higher Education deadline${rows.length === 1 ? "" : "s"}. Next is ${progName ?? "your saved programme"} on ${next.deadline_date}.`,
        verified: true,
        navigateTo: "/modules/higher-education",
      };
    },
  },
};

export function describeActionsForPrompt(): string {
  return Object.values(JARVIS_ACTION_REGISTRY)
    .map(
      (def) =>
        `- ${def.name}: ${def.description} (requiresConfirmation: ${def.requiresConfirmation})`
    )
    .join("\n");
}
