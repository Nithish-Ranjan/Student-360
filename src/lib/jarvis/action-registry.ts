import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import type {
  JarvisActionName,
  JarvisActionResult,
} from "@/types/jarvis";
import { profileUpdateSchema, taskCreateSchema } from "@/features/profile/validation";
import type { StudentProfile, StudentTask } from "@/types/database";

export interface ActionExecutionContext {
  userId: string;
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

const updateProfileActionSchema = z
  .object({
    full_name: z.string().trim().min(2).max(120).optional(),
    phone: z.string().trim().max(30).nullable().optional(),
    college_name: z.string().trim().max(160).nullable().optional(),
    course_name: z.string().trim().max(140).nullable().optional(),
    degree_type: z.string().trim().max(80).nullable().optional(),
    department: z.string().trim().max(120).nullable().optional(),
    course_duration_years: z.coerce.number().int().min(1).max(8).nullable().optional(),
    current_academic_year: z.coerce.number().int().min(1).max(8).nullable().optional(),
    expected_graduation_year: z.coerce.number().int().min(2000).max(2100).nullable().optional(),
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
      spokenSummary: "Taking you to your dashboard now.",
      verified: true,
      navigateTo: "/dashboard",
    };
  },
};

const navigateProfileAction: JarvisActionDefinition<typeof emptySchema> = {
  name: "navigate_profile",
  description: "Navigate the student to My Profile & Settings.",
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

const getProfileAction: JarvisActionDefinition<typeof emptySchema> = {
  name: "get_profile",
  description: "Retrieve the authenticated student's saved profile from Supabase.",
  inputSchema: emptySchema,
  requiresAuth: true,
  requiresConfirmation: false,
  async execute(_params, ctx) {
    const { data, error } = await ctx.supabase
      .from("student_profiles")
      .select(
        "id, full_name, email, college_name, course_name, degree_type, department, current_academic_year, course_duration_years, expected_graduation_year, skills, interests, career_goals, onboarding_completed"
      )
      .eq("id", ctx.userId)
      .single();

    if (error || !data) {
      return {
        success: false,
        action: "get_profile",
        spokenSummary: "I could not retrieve your profile details at the moment.",
        verified: false,
        error: error?.message ?? "Profile not found",
      };
    }

    const profile = data as Partial<StudentProfile>;
    const parts: string[] = [];
    parts.push(`Your profile is registered under ${profile.full_name ?? "your name"}.`);
    if (profile.course_name && profile.college_name) {
      parts.push(`You are studying ${profile.course_name} at ${profile.college_name}.`);
    } else if (profile.college_name) {
      parts.push(`Your institution is listed as ${profile.college_name}.`);
    }
    if (profile.current_academic_year) {
      parts.push(
        profile.course_duration_years
          ? `You are in year ${profile.current_academic_year} of ${profile.course_duration_years}.`
          : `You are in academic year ${profile.current_academic_year}.`
      );
    }
    if (profile.skills && profile.skills.length > 0) {
      parts.push(`You have ${profile.skills.length} skills recorded.`);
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
        spokenSummary: "Those profile details did not pass validation. Please try again.",
        verified: false,
        error: parsed.error.issues[0]?.message ?? "Invalid profile update",
      };
    }

    const { error: updateError } = await ctx.supabase
      .from("student_profiles")
      .update(parsed.data)
      .eq("id", ctx.userId);

    if (updateError) {
      return {
        success: false,
        action: "update_profile",
        spokenSummary: "I could not save the update to your profile.",
        verified: false,
        error: updateError.message,
      };
    }

    // Verify persisted state with a fresh read
    const { data: verifiedRow, error: verifyError } = await ctx.supabase
      .from("student_profiles")
      .select(
        "id, full_name, phone, college_name, course_name, degree_type, department, course_duration_years, current_academic_year, expected_graduation_year, skills, interests, career_goals"
      )
      .eq("id", ctx.userId)
      .single();

    if (verifyError || !verifiedRow) {
      return {
        success: false,
        action: "update_profile",
        spokenSummary:
          "The update was submitted, though I could not verify the saved record.",
        verified: false,
        error: verifyError?.message ?? "Verification read failed",
      };
    }

    const updatedFields = Object.keys(parsed.data).map((k) => k.replaceAll("_", " "));
    return {
      success: true,
      action: "update_profile",
      spokenSummary: `Done. I have updated and verified your ${updatedFields.join(", ")}.`,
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
          spokenSummary: `That task, "${task.title}", is already saved.`,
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
      return {
        success: false,
        action: "create_task",
        spokenSummary: "I could not create that task right now.",
        verified: false,
        error: insertError?.message ?? "Insert failed",
      };
    }

    // Verify persisted task row
    const { data: verifiedRow, error: verifyError } = await ctx.supabase
      .from("tasks")
      .select("id, title, due_date, status")
      .eq("id", inserted.id)
      .eq("user_id", ctx.userId)
      .single();

    if (verifyError || !verifiedRow) {
      return {
        success: false,
        action: "create_task",
        spokenSummary:
          "The task request was sent, though I could not verify that it was saved.",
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
