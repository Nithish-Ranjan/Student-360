import { GoogleGenAI } from "@google/genai";
import { aiOrchestrator, getServiceConfig } from "@/lib/ai/orchestrator";

export const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite";
export const DEFAULT_JARVIS_MODEL = "gemini-3.5-flash-lite";

export type GeminiScope = "general" | "jarvis";

/**
 * Single centrally managed Gemini key strategy (optimized for FREE API budget).
 * Logical services (JARVIS_AI and STUDENT_AI) share GEMINI_API_KEY and the
 * central rate limiter / priority queue inside src/lib/ai/orchestrator.ts.
 */
export function getGeminiConfig(scope: GeminiScope = "general"): {
  apiKey: string | null;
  model: string;
  keySource: "GEMINI_API_KEY" | "none";
} {
  const service = scope === "jarvis" ? "JARVIS_AI" : "STUDENT_AI";
  const cfg = getServiceConfig(service);
  const configured = aiOrchestrator.isConfigured();
  return {
    apiKey: configured ? process.env.GEMINI_API_KEY!.trim() : null,
    model: cfg.model,
    keySource: configured ? "GEMINI_API_KEY" : "none",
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
    throw new Error("GEMINI_API_KEY is not configured on the server.");
  }
  return new GoogleGenAI({ apiKey: cfg.apiKey });
}
