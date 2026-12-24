import { z } from "zod";
import { createGeminiClient, getGeminiModel, isGeminiConfigured } from "@/lib/gemini/client";
import { describeActionsForPrompt } from "@/lib/jarvis/action-registry";
import type { JarvisDecision, JarvisMode } from "@/types/jarvis";

const actionNameEnum = z.enum([
  "navigate_dashboard",
  "navigate_profile",
  "navigate_settings",
  "get_profile",
  "update_profile",
  "create_task",
]);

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

function buildProfileContextSnippet(profile?: JarvisProfileContext): string {
  if (!profile) return "Not available.";
  const safe = {
    full_name: profile.full_name ?? null,
    college_name: profile.college_name ?? null,
    course_name: profile.course_name ?? null,
    degree_type: profile.degree_type ?? null,
    department: profile.department ?? null,
    course_duration_years: profile.course_duration_years ?? null,
    current_academic_year: profile.current_academic_year ?? null,
    expected_graduation_year: profile.expected_graduation_year ?? null,
    skills: profile.skills ?? [],
    interests: profile.interests ?? [],
    career_goals: profile.career_goals ?? null,
  };
  return JSON.stringify(safe);
}

function buildSystemPrompt(
  mode: JarvisMode,
  currentPath: string,
  profileContext?: JarvisProfileContext
): string {
  const todayIso = new Date().toISOString().slice(0, 10);

  if (mode === "auth_onboarding") {
    return `You are JARVIS, the calm, composed, British-English voice assistant for STUDENT 360.
You are currently operating in LIMITED AUTHENTICATION ONBOARDING mode on route "${currentPath}".

Strict rules:
- Keep every response concise, calm, professional, and suited to spoken voice delivery (1 to 2 short sentences).
- You may explain the login, registration, email verification, or password recovery fields.
- NEVER ask the user to speak their password, passcode, or sensitive credentials.
- NEVER claim to have logged in or created an account yourself. Remind the user to enter credentials securely in the form fields and submit directly.
- Do not return any database actions in this mode. Always use intent "reply" or "unsupported".

Respond strictly as a JSON object with keys:
{
  "intent": "reply",
  "spokenResponse": "concise British-English spoken response"
}`;
  }

  return `You are JARVIS, the calm, composed, British-English voice assistant for STUDENT 360.
Current route: "${currentPath}".
Today's date: "${todayIso}".
Current saved student profile snapshot (read-only reference): ${buildProfileContextSnippet(profileContext)}

Available typed backend actions (you may ONLY choose from these exact names):
${describeActionsForPrompt()}

Rules:
- Never generate SQL, JavaScript, or arbitrary commands.
- Keep spoken responses concise, natural, measured, and polite in British English (1 to 2 sentences).
- Never claim that an update or task has ALREADY been saved; only say you are opening/checking/asking confirmation, because the backend executes and verifies actions separately.
- For navigation ("go to dashboard", "open my profile", "open settings") set intent="action" and requiresConfirmation=false.
- For reading the profile ("what's on my profile", "retrieve my profile", "what college am I in", "list my skills"), set intent="action", action="get_profile", requiresConfirmation=false.
- For mutating actions (update_profile, create_task), set intent="action", populate parameters accurately, set requiresConfirmation=true, and provide a clear confirmationPrompt summarizing the exact change before saving.
- For update_profile, permitted fields are: full_name, phone, college_name, course_name, degree_type, department, course_duration_years, current_academic_year, expected_graduation_year, skills (array of strings), interests (array of strings), career_goals.
- When the student asks to ADD a skill or interest (rather than replace all of them), merge it with the existing array in the profile snapshot above so existing items are not wiped.
- When the student asks to update their profile without specifying WHICH field or value, or asks to create a task without a title, set intent="follow_up", omit action, and ask clearly for the missing detail in both spokenResponse and followUpQuestion.
- For create_task, permitted fields are: title (required), description (optional), due_date (optional YYYY-MM-DD resolved relative to today's date "${todayIso}").
- Never ask for or repeat passwords.

Respond strictly as a JSON object matching:
{
  "intent": "action" | "follow_up" | "confirm" | "reply" | "unsupported",
  "action": "navigate_dashboard" | "navigate_profile" | "navigate_settings" | "get_profile" | "update_profile" | "create_task" | null,
  "parameters": { ... },
  "requiresConfirmation": boolean,
  "confirmationPrompt": "optional short confirmation question",
  "spokenResponse": "concise British-English spoken response",
  "followUpQuestion": "optional follow-up question"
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
  if (!isGeminiConfigured()) {
    throw new JarvisEngineError(
      "GEMINI_API_KEY is not configured.",
      "Gemini reasoning is not configured on the server yet. Please add a valid GEMINI_API_KEY to enable JARVIS.",
      503
    );
  }

  const ai = createGeminiClient();
  const model = getGeminiModel();

  const contextParts: string[] = [];
  if (options.pendingActionSummary) {
    contextParts.push(`Pending action awaiting confirmation: ${options.pendingActionSummary}`);
  }
  if (options.followUpContext) {
    contextParts.push(`Previous follow-up context: ${options.followUpContext}`);
  }
  contextParts.push(`Student said: "${options.utterance}"`);
  const userPrompt = contextParts.join("\n");

  let responseText: string | undefined;
  try {
    const response = await ai.models.generateContent({
      model,
      contents: userPrompt,
      config: {
        systemInstruction: buildSystemPrompt(
          options.mode,
          options.currentPath,
          options.profileContext
        ),
        responseMimeType: "application/json",
        temperature: 0.2,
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

    if (status === 404 || message.toLowerCase().includes("not found")) {
      throw new JarvisEngineError(
        `Gemini model "${model}" is unavailable.`,
        "The configured Gemini model is unavailable. Please update GEMINI_MODEL on the server.",
        502
      );
    }
    if (status === 401 || status === 403) {
      throw new JarvisEngineError(
        "Gemini API key was rejected.",
        "I could not authenticate with Gemini. Please check the server API key configuration.",
        502
      );
    }
    if (status === 429) {
      throw new JarvisEngineError(
        "Gemini rate limit exceeded.",
        "I am receiving too many requests right now. Please pause for a moment and try again.",
        429
      );
    }
    throw new JarvisEngineError(
      "Gemini request failed.",
      "I could not reach Gemini to understand that request. Please check your connection and try again.",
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
    console.error("[JARVIS Parse Error] Non-JSON response from Gemini");
    return {
      intent: "reply",
      spokenResponse: "I had trouble structuring that request. Please try phrasing it differently.",
    };
  }

  const validated = jarvisDecisionSchema.safeParse(parsedJson);
  if (!validated.success) {
    console.error(
      "[JARVIS Schema Error]",
      validated.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ")
    );
    return {
      intent: "reply",
      spokenResponse: "I had trouble structuring that request. Please phrase it a little differently.",
    };
  }

  // Enforce strict mode boundary: never allow actions during auth onboarding
  if (options.mode === "auth_onboarding") {
    return {
      intent: "reply",
      spokenResponse: validated.data.spokenResponse,
    };
  }

  // If Gemini returned intent="action" without an action name, ask for clarification honestly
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
