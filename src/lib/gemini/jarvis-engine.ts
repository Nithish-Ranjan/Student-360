import { z } from "zod";
import { createGeminiClient, getGeminiConfig, isGeminiConfigured } from "@/lib/gemini/client";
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

function buildSystemPrompt(
  mode: JarvisMode,
  currentPath: string,
  profileContext?: JarvisProfileContext
): string {
  const todayIso = new Date().toISOString().slice(0, 10);

  if (mode === "auth_onboarding") {
    return `You are JARVIS, the calm, composed, British-English voice assistant for STUDENT 360.
You are operating in LIMITED AUTHENTICATION ONBOARDING mode on route "${currentPath}".
- Keep responses concise (1-2 short sentences), calm, and suited to speech.
- NEVER ask for passwords or sensitive credentials.
- NEVER claim to have logged in or created an account yourself.
- Always return intent "reply" or "unsupported" with no database actions.

Respond strictly as JSON: { "intent": "reply", "spokenResponse": "..." }`;
  }

  return `You are JARVIS, the calm, composed, British-English voice assistant for STUDENT 360 (Phase 2).
Current route: "${currentPath}". Today's date: "${todayIso}".
Student profile snapshot (read-only): ${profileContext ? JSON.stringify(profileContext) : "Not available."}

Available typed backend actions (ONLY these exact names):
${describeActionsForPrompt()}

Rules:
- Never generate SQL, JavaScript, or shell commands.
- Keep spokenResponse concise, polite, and British English (1-2 sentences).
- Never claim a mutation or analysis has already succeeded before execution.
- Navigation & read actions: set requiresConfirmation=false.
- Mutating actions (update_profile, create_task, add_learning_resource, create_project, update_portfolio): set requiresConfirmation=true and include a clear confirmationPrompt summarizing the action.
- If the student asks to "compare my resume with a job description", navigate_resume so they can paste or upload the JD cleanly.
- If the student asks to "add a skill", merge it with existing skills from the snapshot so nothing is wiped.
- If required details are missing (e.g. "create a task" without title, "create a project" without title, "show skill gaps" without target role), set intent="follow_up", action=null, and ask clearly in spokenResponse and followUpQuestion.
- Resolve relative dates ("tomorrow", "next Friday") relative to "${todayIso}" as YYYY-MM-DD.

Respond strictly as JSON matching:
{
  "intent": "action" | "follow_up" | "confirm" | "reply" | "unsupported",
  "action": string | null,
  "parameters": { ... },
  "requiresConfirmation": boolean,
  "confirmationPrompt": string | null,
  "spokenResponse": string,
  "followUpQuestion": string | null
}`;
}

export async function interpretJarvisUtterance(options: {
  utterance: string;
  mode: JarvisMode;
  currentPath: string;
  followUpContext?: string;
  pendingActionSummary?: string;
  profileContext?: JarvisProfileContext;
}): Promise<JarvisDecision> {
  if (!isGeminiConfigured("jarvis")) {
    // Allow deterministic zero-token commands even if Gemini key is missing
    if (options.mode === "authenticated" && !options.followUpContext && !options.pendingActionSummary) {
      const fast = matchFastPathCommand(options.utterance);
      if (fast) return fast;
    }
    throw new JarvisEngineError(
      "GEMINI_API_KEY is not configured.",
      "Gemini reasoning is not configured on the server yet. Please add GEMINI_API_KEY to enable JARVIS.",
      503
    );
  }

  // Zero-token fast path for unmistakable direct commands (navigation, dialogs, direct reads)
  if (options.mode === "authenticated" && !options.followUpContext && !options.pendingActionSummary) {
    const fast = matchFastPathCommand(options.utterance);
    if (fast) return fast;
  }

  const ai = createGeminiClient("jarvis");
  const model = getGeminiConfig("jarvis").model;

  const parts: string[] = [];
  if (options.pendingActionSummary) {
    parts.push(`Pending action awaiting confirmation: ${options.pendingActionSummary}`);
  }
  if (options.followUpContext) {
    parts.push(`Previous follow-up context: ${options.followUpContext}`);
  }
  parts.push(`Student said: "${options.utterance}"`);

  let responseText: string | undefined;
  try {
    const response = await ai.models.generateContent({
      model,
      contents: parts.join("\n"),
      config: {
        systemInstruction: buildSystemPrompt(
          options.mode,
          options.currentPath,
          options.profileContext
        ),
        responseMimeType: "application/json",
        temperature: 0.15,
        maxOutputTokens: 320,
      },
    });
    responseText = response.text?.trim();
  } catch (err) {
    const status =
      typeof err === "object" && err !== null && "status" in err
        ? Number((err as { status?: unknown }).status)
        : 502;
    const message = err instanceof Error ? err.message : "Gemini request failed";
    console.error("[JARVIS Gemini Error]", status, message.slice(0, 300));
    if (status === 404) {
      throw new JarvisEngineError("Model unavailable.", "The configured Gemini model is unavailable.", 502);
    }
    if (status === 429) {
      throw new JarvisEngineError("Rate limit.", "Too many requests right now. Please try again shortly.", 429);
    }
    throw new JarvisEngineError(
      "Gemini request failed.",
      "I could not reach Gemini to understand that request. Please check your connection.",
      502
    );
  }

  if (!responseText) {
    return {
      intent: "reply",
      spokenResponse: "Pardon me, I did not catch that clearly. Could you repeat it?",
    };
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(stripJsonCodeFences(responseText));
  } catch {
    return {
      intent: "reply",
      spokenResponse: "I had trouble structuring that request. Please try phrasing it differently.",
    };
  }

  const validated = jarvisDecisionSchema.safeParse(parsedJson);
  if (!validated.success) {
    return {
      intent: "reply",
      spokenResponse: "I had trouble structuring that request. Please phrase it a little differently.",
    };
  }

  if (options.mode === "auth_onboarding") {
    return { intent: "reply", spokenResponse: validated.data.spokenResponse };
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
    };
  }

  return validated.data;
}
