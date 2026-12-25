import crypto from "node:crypto";
import type { z } from "zod";
import {
  createGeminiClient,
  getGeminiConfig,
  type GeminiScope,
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
 * Deterministic SHA-256 cache key so identical unchanged requests skip Gemini completely.
 */
export function computeAnalysisInputHash(parts: unknown[]): string {
  return crypto
    .createHash("sha256")
    .update(JSON.stringify(parts))
    .digest("hex")
    .slice(0, 32);
}

/**
 * Shared server-side Gemini JSON generation utility with:
 * - Explicit scope ("general" vs "jarvis") for dedicated API key support
 * - maxOutputTokens guard to prevent runaway token spend
 * - Honest error handling & strict Zod validation
 */
export async function generateStructuredJson<TSchema extends z.ZodTypeAny>(options: {
  systemInstruction: string;
  prompt: string;
  schema: TSchema;
  temperature?: number;
  maxOutputTokens?: number;
  scope?: GeminiScope;
}): Promise<{ data: z.infer<TSchema>; model: string; keySource: string }> {
  const scope = options.scope ?? "general";
  const cfg = getGeminiConfig(scope);
  if (!cfg.apiKey) {
    throw new GeminiStructuredError(
      `Gemini key not configured for scope "${scope}".`,
      "AI analysis is not configured on the server yet. Add GEMINI_API_KEY in .env.local.",
      503
    );
  }

  const ai = createGeminiClient(scope);
  const model = cfg.model;

  let rawText: string | undefined;
  try {
    const response = await ai.models.generateContent({
      model,
      contents: options.prompt,
      config: {
        systemInstruction: options.systemInstruction,
        responseMimeType: "application/json",
        temperature: options.temperature ?? 0.15,
        maxOutputTokens: options.maxOutputTokens ?? 1200,
      },
    });
    rawText = response.text?.trim();
  } catch (err) {
    const status =
      typeof err === "object" && err !== null && "status" in err
        ? Number((err as { status?: unknown }).status)
        : 502;
    const msg = err instanceof Error ? err.message : "Gemini request failed";
    console.error("[Gemini Structured Error]", scope, model, status, msg.slice(0, 260));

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
        "Gemini authentication failed. Check the server API key configuration.",
        502
      );
    }
    if (status === 429) {
      throw new GeminiStructuredError(
        "Gemini rate limit exceeded.",
        "AI rate limit reached temporarily. Please wait a moment and try again.",
        429
      );
    }
    if (status === 503) {
      throw new GeminiStructuredError(
        "Gemini temporarily unavailable.",
        "Gemini is experiencing high demand right now. Please try again in a few seconds.",
        503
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
      "The AI response did not match the expected structure. Please try again.",
      502
    );
  }

  return { data: validated.data, model, keySource: cfg.keySource };
}
