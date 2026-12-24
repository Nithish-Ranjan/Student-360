import { GoogleGenAI } from "@google/genai";

export const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite";

export function isGeminiConfigured(): boolean {
  const key = process.env.GEMINI_API_KEY;
  return Boolean(key && key.trim().length > 10 && !key.includes("your-gemini-"));
}

export function getGeminiModel(): string {
  const configured = process.env.GEMINI_MODEL?.trim();
  const model = configured && configured.length > 0 ? configured : DEFAULT_GEMINI_MODEL;
  return model.startsWith("models/") ? model.slice("models/".length) : model;
}

export function createGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || !isGeminiConfigured()) {
    throw new Error(
      "GEMINI_API_KEY is not configured on the server. Add it to .env.local to enable JARVIS reasoning."
    );
  }
  return new GoogleGenAI({ apiKey });
}
