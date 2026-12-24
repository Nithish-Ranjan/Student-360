import { z } from "zod";
import { createGeminiClient, getGeminiModel, isGeminiConfigured } from "@/lib/gemini/client";
import { describeActionsForPrompt } from "@/lib/jarvis/action-registry";
import type { JarvisDecision, JarvisMode } from "@/types/jarvis";

const jarvisDecisionSchema = z.object({
  intent: z.enum(["action", "follow_up", "confirm", "reply", "unsupported"]),
  action: z
    .enum([
      "navigate_dashboard",
      "navigate_profile",
      "get_profile",
      "update_profile",
      "create_task",
    ])
    .optional(),
  parameters: z.record(z.unknown()).optional(),
  requiresConfirmation: z.boolean().optional(),
  confirmationPrompt: z.string().optional(),
  spokenResponse: z.string().min(1),
  followUpQuestion: z.string().optional(),
});

function buildSystemPrompt(mode: JarvisMode, currentPath: string): string {
  if (mode === "auth_onboarding") {
    return `You are JARVIS, the refined, calm, British-English voice assistant for STUDENT 360.
You are currently operating in LIMITED AUTHENTICATION ONBOARDING mode on route "${currentPath}".

Strict rules:
- Keep every response concise, calm, professional, and suited to spoken voice delivery (1 to 2 short sentences).
- You may explain the login, registration, email verification, or password recovery fields.
- NEVER ask the user to speak their password, passcode, or sensitive credentials.
- NEVER claim to have logged in or created an account yourself. Remind the user to enter credentials securely in the form fields and confirm before submitting.
- Do not return any database actions in this mode. Always use intent "reply" or "unsupported".

Respond strictly as a JSON object with keys:
{
  "intent": "reply",
  "spokenResponse": "concise British-English spoken response"
}`;
  }

  return `You are JARVIS, the refined, calm, British-English voice assistant for STUDENT 360.
Current route: "${currentPath}".

Available typed backend actions (you may ONLY choose from these exact names):
${describeActionsForPrompt()}

Rules:
- Never generate SQL, JavaScript, or arbitrary commands.
- Keep spoken responses concise, natural, measured, and polite in British English (1 to 2 sentences).
- For navigation ("go to dashboard", "open my profile") or reading the profile ("what's on my profile"), set intent="action" and requiresConfirmation=false.
- For mutating actions (update_profile, create_task), set intent="action", populate parameters carefully, set requiresConfirmation=true, and provide a clear confirmationPrompt asking the student to confirm before saving.
- For update_profile, permitted fields are: full_name, phone, college_name, course_name, degree_type, department, course_duration_years, current_academic_year, expected_graduation_year, skills (array of strings), interests (array of strings), career_goals.
- For create_task, permitted fields are: title (required), description (optional), due_date (optional YYYY-MM-DD).
- If required information is missing (for example, the user says "create a task" with no title), set intent="follow_up" and ask for the missing detail in both spokenResponse and followUpQuestion.
- Never ask for or repeat passwords.

Respond strictly as a JSON object matching:
{
  "intent": "action" | "follow_up" | "confirm" | "reply" | "unsupported",
  "action": "navigate_dashboard" | "navigate_profile" | "get_profile" | "update_profile" | "create_task",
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
}): Promise<JarvisDecision> {
  if (!isGeminiConfigured()) {
    // Honest deterministic fallback only for basic navigation when GEMINI_API_KEY is missing.
    const lowered = options.utterance.toLowerCase();
    if (options.mode === "authenticated") {
      if (lowered.includes("dashboard") || lowered.includes("home")) {
        return {
          intent: "action",
          action: "navigate_dashboard",
          parameters: {},
          requiresConfirmation: false,
          spokenResponse: "Taking you to your dashboard.",
        };
      }
      if (lowered.includes("profile") && (lowered.includes("open") || lowered.includes("go"))) {
        return {
          intent: "action",
          action: "navigate_profile",
          parameters: {},
          requiresConfirmation: false,
          spokenResponse: "Opening your profile.",
        };
      }
      if (lowered.includes("profile")) {
        return {
          intent: "action",
          action: "get_profile",
          parameters: {},
          requiresConfirmation: false,
          spokenResponse: "Checking your profile now.",
        };
      }
    }
    return {
      intent: "unsupported",
      spokenResponse:
        "Gemini reasoning is not configured in this environment yet. Please add GEMINI_API_KEY on the server to enable full JARVIS understanding.",
    };
  }

  const ai = createGeminiClient();
  const model = getGeminiModel();
  const userPrompt = options.followUpContext
    ? `Previous context: ${options.followUpContext}\nStudent said: "${options.utterance}"`
    : `Student said: "${options.utterance}"`;

  const response = await ai.models.generateContent({
    model,
    contents: userPrompt,
    config: {
      systemInstruction: buildSystemPrompt(options.mode, options.currentPath),
      responseMimeType: "application/json",
      temperature: 0.2,
    },
  });

  const text = response.text?.trim();
  if (!text) {
    return {
      intent: "reply",
      spokenResponse: "Pardon me, I did not catch that clearly. Could you repeat it?",
    };
  }

  const parsedJson: unknown = JSON.parse(text);
  const validated = jarvisDecisionSchema.safeParse(parsedJson);
  if (!validated.success) {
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

  return validated.data;
}
