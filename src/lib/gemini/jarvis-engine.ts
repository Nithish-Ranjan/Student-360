import { z } from "zod";
import { aiOrchestrator, AIOrchestratorError } from "@/lib/ai/orchestrator";
import { aiTelemetry } from "@/lib/ai/telemetry";
import { describeActionsForPrompt } from "@/lib/jarvis/action-registry";
import { matchFastPathCommand } from "@/lib/jarvis/fast-path";
import {
  JARVIS_ACTION_NAMES,
  type JarvisDecision,
  type JarvisMode,
} from "@/types/jarvis";

const actionNameEnum = z.enum(JARVIS_ACTION_NAMES);

const jarvisDecisionSchema = z.object({
  intent: z.enum(["action", "follow_up", "confirm", "reply", "unsupported"]),
  action: actionNameEnum.nullish().transform((v) => v ?? undefined),
  parameters: z
    .record(z.unknown())
    .nullish()
    .transform((v) => v ?? undefined),
  requiresConfirmation: z
    .boolean()
    .nullish()
    .transform((v) => v ?? undefined),
  confirmationPrompt: z
    .string()
    .nullish()
    .transform((v) => (v && v.trim().length > 0 ? v.trim() : undefined)),
  spokenResponse: z.string().trim().min(1),
  followUpQuestion: z
    .string()
    .nullish()
    .transform((v) => (v && v.trim().length > 0 ? v.trim() : undefined)),
});

export interface JarvisProfileContext {
  full_name?: string | null;
  college_name?: string | null;
  course_name?: string | null;
  degree_type?: string | null;
  department?: string | null;
  course_duration_years?: number | null;
  current_academic_year?: number | null;
  expected_graduation_year?: number | null;
  skills?: string[];
  interests?: string[];
  career_goals?: string | null;
}

export class JarvisEngineError extends Error {
  status: number;
  spokenMessage: string;
  constructor(message: string, spokenMessage: string, status = 502) {
    super(message);
    this.name = "JarvisEngineError";
    this.status = status;
    this.spokenMessage = spokenMessage;
  }
}

function stripJsonCodeFences(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return fenced ? (fenced[1] ?? "").trim() : trimmed;
}

function buildCompactProfileContext(profile?: JarvisProfileContext): string {
  if (!profile) return "none";
  const bits: string[] = [];
  if (profile.full_name) bits.push(`name=${profile.full_name}`);
  if (profile.course_name) bits.push(`course=${profile.course_name}`);
  if (profile.college_name) bits.push(`college=${profile.college_name}`);
  if (profile.skills && profile.skills.length > 0) bits.push(`skills=[${profile.skills.join(",")}]`);
  return bits.join("; ") || "minimal";
}

function buildSystemPrompt(
  mode: JarvisMode,
  currentPath: string,
  profileContext?: JarvisProfileContext
): string {
  const todayIso = new Date().toISOString().slice(0, 10);

  if (mode === "auth_onboarding") {
    return `JARVIS (STUDENT 360) limited auth mode on "${currentPath}". 1-2 short British English sentences. Never ask for passwords. Never claim login succeeded. Return JSON: {"intent":"reply","spokenResponse":"..."}`;
  }

  return `JARVIS (STUDENT 360) on "${currentPath}", date ${todayIso}. Profile: ${buildCompactProfileContext(profileContext)}.
Actions (exact names only):
${describeActionsForPrompt()}
Rules: Concise British English (1-2 sentences). Never invent SQL/JS/success. Mutations (update_profile, create_task, add_learning_resource, create_project, update_portfolio) requireConfirmation=true. Missing info -> intent="follow_up", action=null. Merge new skills with existing. Resolve relative dates to YYYY-MM-DD.
JSON: {"intent":"action"|"follow_up"|"confirm"|"reply"|"unsupported","action":string|null,"parameters":{},"requiresConfirmation":boolean,"confirmationPrompt":string|null,"spokenResponse":string,"followUpQuestion":string|null}`;
}

export async function interpretJarvisUtterance(options: {
  utterance: string;
  mode: JarvisMode;
  currentPath: string;
  followUpContext?: string;
  pendingActionSummary?: string;
  profileContext?: JarvisProfileContext;
}): Promise<JarvisDecision & { source?: "local" | "gemini" }> {
  // 1. LOCAL PROCESSING FIRST — 0 Gemini tokens for known commands!
  if (
    options.mode === "authenticated" &&
    !options.followUpContext &&
    !options.pendingActionSummary
  ) {
    const localMatch = matchFastPathCommand(options.utterance);
    if (localMatch) {
      aiTelemetry.recordRequest("JARVIS_AI");
      aiTelemetry.recordLocalHandled("JARVIS_AI");
      return { ...localMatch, source: "local" };
    }
  }

  // 2. Fallback to high-priority JARVIS_AI Gemini orchestrator ONLY when needed
  const parts: string[] = [];
  if (options.pendingActionSummary) {
    parts.push(`Pending: ${options.pendingActionSummary}`);
  }
  if (options.followUpContext) {
    parts.push(`Context: ${options.followUpContext}`);
  }
  parts.push(`Said: "${options.utterance}"`);

  let responseText = "";
  try {
    const res = await aiOrchestrator.generate({
      service: "JARVIS_AI",
      systemInstruction: buildSystemPrompt(
        options.mode,
        options.currentPath,
        options.profileContext
      ),
      prompt: parts.join("\n"),
      responseMimeType: "application/json",
      maxOutputTokens: 280,
      temperature: 0.15,
    });
    responseText = res.text;
  } catch (err) {
    if (err instanceof AIOrchestratorError) {
      return {
        intent: "unsupported",
        spokenResponse:
          err.code === "RATE_LIMITED" || err.code === "CIRCUIT_OPEN" || err.code === "UNAVAILABLE"
            ? "Gemini is temporarily busy, so I can only run direct commands like open dashboard, open resume, upload resume, show pending tasks, or open portfolio right now."
            : err.userMessage,
        source: "local",
      };
    }
    throw new JarvisEngineError(
      "JARVIS reasoning failed.",
      "I could not process that request right now. Simple navigation commands remain available.",
      502
    );
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(stripJsonCodeFences(responseText));
  } catch {
    return {
      intent: "reply",
      spokenResponse: "I had trouble structuring that request. Please phrase it differently.",
      source: "gemini",
    };
  }

  const validated = jarvisDecisionSchema.safeParse(parsedJson);
  if (!validated.success) {
    return {
      intent: "reply",
      spokenResponse: "I had trouble structuring that request. Please try again.",
      source: "gemini",
    };
  }

  if (options.mode === "auth_onboarding") {
    return { intent: "reply", spokenResponse: validated.data.spokenResponse, source: "gemini" };
  }

  if (validated.data.intent === "action" && !validated.data.action) {
    return {
      intent: "follow_up",
      spokenResponse:
        validated.data.followUpQuestion ??
        "Could you clarify which action you would like me to perform?",
      followUpQuestion:
        validated.data.followUpQuestion ??
        "Could you clarify which action you would like me to perform?",
      source: "gemini",
    };
  }

  return { ...validated.data, source: "gemini" };
}
