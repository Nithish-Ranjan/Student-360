import type { z } from "zod";
import {
  createGeminiClient,
  getGeminiModel,
  isGeminiConfigured,
} from "@/lib/gemini/client";

export class GeminiStructuredError extends Error {
  status: number;
  userMessage: string;
  constructor(message: string, userMessage: string, status = 502) {
    super(message);
    this.name = "GeminiStructuredError";
    this.status = status;
    this.userMessage = userMessage;
  }
}

export function stripJsonCodeFences(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return fenced ? (fenced[1] ?? "").trim() : trimmed;
}

/**
 * Shared server-side Gemini JSON generation utility used across all Phase 2 AI modules.
 * Guarantees honest error surfacing, strict Zod validation, and model attribution.
 */
export async function generateStructuredJson<TSchema extends z.ZodTypeAny>(options: {
  systemInstruction: string;
  prompt: string;
  schema: TSchema;
  temperature?: number;
}): Promise<{ data: z.infer<TSchema>; model: string }> {
  if (!isGeminiConfigured()) {
    throw new GeminiStructuredError(
      "GEMINI_API_KEY is not configured.",
      "AI analysis is not configured on the server yet. Add GEMINI_API_KEY to enable Gemini features.",
      503
    );
  }

  const ai = createGeminiClient();
  const model = getGeminiModel();

  let rawText: string | undefined;
  try {
    const response = await ai.models.generateContent({
      model,
      contents: options.prompt,
      config: {
        systemInstruction: options.systemInstruction,
        responseMimeType: "application/json",
        temperature: options.temperature ?? 0.2,
      },
    });
    rawText = response.text?.trim();
  } catch (err) {
    const status =
      typeof err === "object" && err !== null && "status" in err
        ? Number((err as { status?: unknown }).status)
        : 502;
    const msg = err instanceof Error ? err.message : "Gemini request failed";
    console.error("[Gemini Structured Error]", status, msg.slice(0, 300));

    if (status === 404 || msg.toLowerCase().includes("not found")) {
      throw new GeminiStructuredError(
        `Gemini model "${model}" is unavailable.`,
        "The configured Gemini model is unavailable. Update GEMINI_MODEL on the server.",
        502
      );
    }
    if (status === 401 || status === 403) {
      throw new GeminiStructuredError(
        "Gemini API key was rejected.",
        "Gemini authentication failed. Check GEMINI_API_KEY on the server.",
        502
      );
    }
    if (status === 429) {
      throw new GeminiStructuredError(
        "Gemini rate limit exceeded.",
        "AI request limit reached temporarily. Please wait a moment and try again.",
        429
      );
    }
    throw new GeminiStructuredError(
      "Gemini request failed.",
      "Unable to reach Gemini right now. Please check your connection and try again.",
      502
    );
  }

  if (!rawText) {
    throw new GeminiStructuredError(
      "Empty Gemini response.",
      "Gemini returned an empty response. Please try again.",
      502
    );
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(stripJsonCodeFences(rawText));
  } catch {
    throw new GeminiStructuredError(
      "Non-JSON response from Gemini.",
      "The AI returned an unreadable format. Please try again.",
      502
    );
  }

  const validated = options.schema.safeParse(parsedJson);
  if (!validated.success) {
    console.error(
      "[Gemini Schema Validation]",
      validated.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ")
    );
    throw new GeminiStructuredError(
      "Gemini JSON failed schema validation.",
      "The AI response did not match the required structure. Please try again.",
      502
    );
  }

  return { data: validated.data, model };
}
