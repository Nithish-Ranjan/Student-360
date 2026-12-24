import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import type {
  JarvisActionName,
  JarvisActionResult,
} from "@/types/jarvis";
import { profileUpdateSchema, taskCreateSchema } from "@/features/profile/validation";
import {
  ensureStudentProfileRow,
  formatProfileDatabaseError,
  verifyProfileFieldsMatch,
} from "@/lib/security/profile";
import type { StudentProfile, StudentTask } from "@/types/database";

export interface ActionExecutionContext {
  userId: string;
  userEmail?: string;
  userMetadata?: Record<string, unknown>;
  supabase: SupabaseClient;
  clientRequestId?: string;
}

export interface JarvisActionDefinition<TSchema extends z.ZodTypeAny = z.ZodTypeAny> {
  name: JarvisActionName;
  description: string;
  inputSchema: TSchema;
  requiresAuth: boolean;
  requiresConfirmation: boolean;
  execute: (
    params: z.infer<TSchema>,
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

const navigateDashboardAction: JarvisActionDefinition<typeof emptySchema> = {
  name: "navigate_dashboard",
  description: "Navigate the student to the main STUDENT 360 Dashboard.",
  inputSchema: emptySchema,
  requiresAuth: true,
  requiresConfirmation: false,
  async execute() {
    return {
      success: true,
      action: "navigate_dashboard",
      spokenSummary: "Opening your dashboard now.",
      verified: true,
      navigateTo: "/dashboard",
    };
  },
};

const navigateProfileAction: JarvisActionDefinition<typeof emptySchema> = {
  name: "navigate_profile",
  description: "Navigate the student to My Profile to view or edit their details.",
  inputSchema: emptySchema,
  requiresAuth: true,
  requiresConfirmation: false,
  async execute() {
    return {
      success: true,
      action: "navigate_profile",
      spokenSummary: "Opening your profile now.",
      verified: true,
      navigateTo: "/profile",
    };
  },
};

const navigateSettingsAction: JarvisActionDefinition<typeof emptySchema> = {
  name: "navigate_settings",
  description: "Navigate the student to Account Settings & Security.",
  inputSchema: emptySchema,
  requiresAuth: true,
  requiresConfirmation: false,
  async execute() {
    return {
      success: true,
      action: "navigate_settings",
      spokenSummary: "Opening your settings now.",
      verified: true,
      navigateTo: "/settings",
    };
  },
};

const getProfileAction: JarvisActionDefinition<typeof emptySchema> = {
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

    const profile: Partial<StudentProfile> = {
      id: ensured.profile.id,
      full_name: ensured.profile.full_name,
      email: ensured.profile.email,
      college_name: ensured.profile.college_name,
      course_name: ensured.profile.course_name,
      degree_type: ensured.profile.degree_type,
      department: ensured.profile.department,
      current_academic_year: ensured.profile.current_academic_year,
      course_duration_years: ensured.profile.course_duration_years,
      expected_graduation_year: ensured.profile.expected_graduation_year,
      skills: ensured.profile.skills,
      interests: ensured.profile.interests,
      career_goals: ensured.profile.career_goals,
      onboarding_completed: ensured.profile.onboarding_completed,
    };

    const parts: string[] = [];
    parts.push(`Your profile is registered under ${profile.full_name ?? "your name"}.`);

    if (profile.course_name && profile.college_name) {
      parts.push(`You are studying ${profile.course_name} at ${profile.college_name}.`);
    } else if (profile.college_name) {
      parts.push(`Your college is listed as ${profile.college_name}.`);
    } else if (profile.course_name) {
      parts.push(`Your course is listed as ${profile.course_name}.`);
    }

    if (profile.department) {
      parts.push(`Your department is ${profile.department}.`);
    }

    if (profile.current_academic_year) {
      parts.push(
        profile.course_duration_years
          ? `You are in year ${profile.current_academic_year} of ${profile.course_duration_years}.`
          : `You are in academic year ${profile.current_academic_year}.`
      );
    }

    if (profile.expected_graduation_year) {
      parts.push(`Expected graduation is ${profile.expected_graduation_year}.`);
    }

    if (profile.skills && profile.skills.length > 0) {
      const sample = profile.skills.slice(0, 4).join(", ");
      const more = profile.skills.length > 4 ? `, and ${profile.skills.length - 4} more` : "";
      parts.push(`Your skills include ${sample}${more}.`);
    }

    if (profile.career_goals) {
      const trimmedGoal = profile.career_goals.trim();
      const shortGoal =
        trimmedGoal.length > 120 ? `${trimmedGoal.slice(0, 117)}...` : trimmedGoal;
      parts.push(`Your career goal is: ${shortGoal}`);
    }

    return {
      success: true,
      action: "get_profile",
      spokenSummary: parts.join(" "),
      verified: true,
      data: { profile },
    };
  },
};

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

const updateProfileAction: JarvisActionDefinition<typeof updateProfileActionSchema> = {
  name: "update_profile",
  description:
    "Update one or more permitted fields on the authenticated student's profile. Requires confirmation before execution.",
  inputSchema: updateProfileActionSchema,
  requiresAuth: true,
  requiresConfirmation: true,
  async execute(params, ctx) {
    const parsed = profileUpdateSchema.safeParse(params);
    if (!parsed.success) {
      return {
        success: false,
        action: "update_profile",
        spokenSummary:
          parsed.error.issues[0]?.message ??
          "Those profile details did not pass validation. Please try again.",
        verified: false,
        error: parsed.error.issues[0]?.message ?? "Invalid profile update",
      };
    }

    // Ensure profile row exists before updating so PostgREST never silently updates 0 rows.
    const ensured = await ensureStudentProfileRow(ctx.supabase, {
      id: ctx.userId,
      email: ctx.userEmail,
      user_metadata: ctx.userMetadata ?? {},
    });

    if (!ensured.profile) {
      return {
        success: false,
        action: "update_profile",
        spokenSummary: "I could not access your profile record in Supabase to apply that update.",
        verified: false,
        error: ensured.error ?? "Profile record unavailable",
      };
    }

    // Cross-field validation against existing DB values for partial updates.
    const nextYear =
      parsed.data.current_academic_year !== undefined
        ? parsed.data.current_academic_year
        : ensured.profile.current_academic_year;
    const nextDuration =
      parsed.data.course_duration_years !== undefined
        ? parsed.data.course_duration_years
        : ensured.profile.course_duration_years;

    if (nextYear != null && nextDuration != null && nextYear > nextDuration) {
      const msg = `Current academic year (${nextYear}) cannot exceed your course duration of ${nextDuration} years.`;
      return {
        success: false,
        action: "update_profile",
        spokenSummary: msg,
        verified: false,
        error: msg,
      };
    }

    const { error: updateError } = await ctx.supabase
      .from("student_profiles")
      .update(parsed.data)
      .eq("id", ctx.userId);

    if (updateError) {
      const friendly = formatProfileDatabaseError(updateError);
      return {
        success: false,
        action: "update_profile",
        spokenSummary: friendly,
        verified: false,
        error: updateError.message,
      };
    }

    // Verify persisted state with a fresh read and compare every updated field.
    const { data: verifiedRow, error: verifyError } = await ctx.supabase
      .from("student_profiles")
      .select(
        "id, full_name, phone, college_name, course_name, degree_type, department, course_duration_years, current_academic_year, expected_graduation_year, skills, interests, career_goals, updated_at"
      )
      .eq("id", ctx.userId)
      .single();

    if (verifyError || !verifiedRow) {
      return {
        success: false,
        action: "update_profile",
        spokenSummary:
          "The update was submitted, though I could not verify the saved record in Supabase.",
        verified: false,
        error: verifyError?.message ?? "Verification read failed",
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
        spokenSummary:
          "I submitted the update, but the saved values did not match when I verified your profile.",
        verified: false,
        error: `Field mismatch on: ${mismatches.join(", ")}`,
      };
    }

    const descriptions = Object.entries(parsed.data).map(([k, v]) =>
      formatFieldValueForSpeech(k, v)
    );
    const spokenDetail =
      descriptions.length === 1 && !descriptions[0]!.startsWith("cleared ")
        ? `updated your ${descriptions[0]}`
        : `updated ${descriptions.join(", ")}`;

    return {
      success: true,
      action: "update_profile",
      spokenSummary: `Done. I have ${spokenDetail} and verified it in your profile.`,
      verified: true,
      data: { profile: verifiedRow, updatedFields: Object.keys(parsed.data) },
    };
  },
};

const createTaskAction: JarvisActionDefinition<typeof taskCreateSchema> = {
  name: "create_task",
  description:
    "Create a new personal task for the authenticated student in the Supabase tasks table. Requires confirmation before execution.",
  inputSchema: taskCreateSchema,
  requiresAuth: true,
  requiresConfirmation: true,
  async execute(params, ctx) {
    const requestId = params.client_request_id ?? ctx.clientRequestId ?? null;

    if (requestId) {
      const { data: existing } = await ctx.supabase
        .from("tasks")
        .select("id, title, description, due_date, status, created_at")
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
      .select("id, title, description, due_date, status, created_at")
      .single();

    if (insertError || !inserted) {
      if (insertError?.code === "23505" && requestId) {
        const { data: existing } = await ctx.supabase
          .from("tasks")
          .select("id, title, description, due_date, status, created_at")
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

      return {
        success: false,
        action: "create_task",
        spokenSummary: "I could not save that task to Supabase right now.",
        verified: false,
        error: insertError?.message ?? "Insert failed",
      };
    }

    // Verify persisted task row with a fresh read and confirm title matches
    const { data: verifiedRow, error: verifyError } = await ctx.supabase
      .from("tasks")
      .select("id, title, description, due_date, status")
      .eq("id", inserted.id)
      .eq("user_id", ctx.userId)
      .single();

    if (verifyError || !verifiedRow || verifiedRow.title !== params.title) {
      return {
        success: false,
        action: "create_task",
        spokenSummary:
          "The task request was sent, though I could not verify that it was saved in Supabase.",
        verified: false,
        error: verifyError?.message ?? "Verification read failed",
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
};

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

export const JARVIS_ACTION_REGISTRY: Record<
  JarvisActionName,
  RegisteredJarvisAction
> = {
  navigate_dashboard: {
    ...navigateDashboardAction,
    execute: (params, ctx) =>
      navigateDashboardAction.execute(params as z.infer<typeof emptySchema>, ctx),
  },
  navigate_profile: {
    ...navigateProfileAction,
    execute: (params, ctx) =>
      navigateProfileAction.execute(params as z.infer<typeof emptySchema>, ctx),
  },
  navigate_settings: {
    ...navigateSettingsAction,
    execute: (params, ctx) =>
      navigateSettingsAction.execute(params as z.infer<typeof emptySchema>, ctx),
  },
  get_profile: {
    ...getProfileAction,
    execute: (params, ctx) =>
      getProfileAction.execute(params as z.infer<typeof emptySchema>, ctx),
  },
  update_profile: {
    ...updateProfileAction,
    execute: (params, ctx) =>
      updateProfileAction.execute(
        params as z.infer<typeof updateProfileActionSchema>,
        ctx
      ),
  },
  create_task: {
    ...createTaskAction,
    execute: (params, ctx) =>
      createTaskAction.execute(params as z.infer<typeof taskCreateSchema>, ctx),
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
