import { GoogleGenAI } from "@google/genai";

export const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite";
export const DEFAULT_JARVIS_MODEL = "gemini-3.5-flash-lite";

export type GeminiScope = "general" | "jarvis";

function isValidKey(value: string | undefined): value is string {
  return Boolean(value && value.trim().length > 10 && !value.includes("your-"));
}

function normalizeModel(raw: string | undefined, fallback: string): string {
  const trimmed = raw?.trim();
  const chosen = trimmed && trimmed.length > 0 ? trimmed : fallback;
  return chosen.startsWith("models/") ? chosen.slice("models/".length) : chosen;
}

/**
 * Resolves server-side Gemini configuration for either:
 * - "jarvis": prefers JARVIS_GEMINI_API_KEY / JARVIS_GEMINI_MODEL when set,
 *   otherwise explicitly uses GEMINI_API_KEY / GEMINI_MODEL.
 * - "general": uses GEMINI_API_KEY / GEMINI_MODEL.
 *
 * Keys remain strictly server-side and are never logged or exposed to the client.
 */
export function getGeminiConfig(scope: GeminiScope = "general"): {
  apiKey: string | null;
  model: string;
  keySource: "JARVIS_GEMINI_API_KEY" | "GEMINI_API_KEY" | "none";
} {
  if (scope === "jarvis") {
    const dedicatedKey = process.env.JARVIS_GEMINI_API_KEY;
    if (isValidKey(dedicatedKey)) {
      return {
        apiKey: dedicatedKey.trim(),
        model: normalizeModel(
          process.env.JARVIS_GEMINI_MODEL ?? process.env.GEMINI_MODEL,
          DEFAULT_JARVIS_MODEL
        ),
        keySource: "JARVIS_GEMINI_API_KEY",
      };
    }
  }

  const sharedKey = process.env.GEMINI_API_KEY;
  if (isValidKey(sharedKey)) {
    return {
      apiKey: sharedKey.trim(),
      model: normalizeModel(
        scope === "jarvis"
          ? process.env.JARVIS_GEMINI_MODEL ?? process.env.GEMINI_MODEL
          : process.env.GEMINI_MODEL,
        scope === "jarvis" ? DEFAULT_JARVIS_MODEL : DEFAULT_GEMINI_MODEL
      ),
      keySource: "GEMINI_API_KEY",
    };
  }

  return {
    apiKey: null,
    model: normalizeModel(process.env.GEMINI_MODEL, DEFAULT_GEMINI_MODEL),
    keySource: "none",
  };
}

export function isGeminiConfigured(scope: GeminiScope = "general"): boolean {
  return getGeminiConfig(scope).apiKey !== null;
}

export function getGeminiModel(scope: GeminiScope = "general"): string {
  return getGeminiConfig(scope).model;
}

export function createGeminiClient(scope: GeminiScope = "general"): GoogleGenAI {
  const cfg = getGeminiConfig(scope);
  if (!cfg.apiKey) {
    throw new Error(
      scope === "jarvis"
        ? "Neither JARVIS_GEMINI_API_KEY nor GEMINI_API_KEY is configured on the server."
        : "GEMINI_API_KEY is not configured on the server."
    );
  }
  return new GoogleGenAI({ apiKey: cfg.apiKey });
}
