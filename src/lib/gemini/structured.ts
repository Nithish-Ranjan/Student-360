import crypto from "node:crypto";
import type { z } from "zod";
import {
  aiOrchestrator,
  AIOrchestratorError,
} from "@/lib/ai/orchestrator";
import type { GeminiScope } from "@/lib/gemini/client";

export class GeminiStructuredError extends Error {
  status: number;
  userMessage: string;
  code?: string;
  constructor(message: string, userMessage: string, status = 502, code?: string) {
    super(message);
    this.name = "GeminiStructuredError";
    this.status = status;
    this.userMessage = userMessage;
    this.code = code;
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
 * Routes structured Gemini JSON calls through the CentralAIOrchestrator
 * (shared RPM limiter, priority queue, dedup, timeout, bounded retries & telemetry).
 */
export async function generateStructuredJson<TSchema extends z.ZodTypeAny>(options: {
  systemInstruction: string;
  prompt: string;
  schema: TSchema;
  temperature?: number;
  maxOutputTokens?: number;
  scope?: GeminiScope;
  dedupKey?: string;
}): Promise<{
  data: z.infer<TSchema>;
  model: string;
  keySource: string;
  usage: { promptTokenCount: number; candidatesTokenCount: number; totalTokenCount: number };
}> {
  const service = options.scope === "jarvis" ? "JARVIS_AI" : "STUDENT_AI";

  let result;
  try {
    result = await aiOrchestrator.generate({
      service,
      systemInstruction: options.systemInstruction,
      prompt: options.prompt,
      responseMimeType: "application/json",
      maxOutputTokens: options.maxOutputTokens,
      temperature: options.temperature,
      dedupKey: options.dedupKey,
    });
  } catch (err) {
    if (err instanceof AIOrchestratorError) {
      throw new GeminiStructuredError(err.message, err.userMessage, err.status, err.code);
    }
    throw new GeminiStructuredError(
      "Unexpected AI orchestration error.",
      "Unable to complete AI processing right now.",
      502
    );
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(stripJsonCodeFences(result.text));
  } catch {
    throw new GeminiStructuredError(
      "Non-JSON response from Gemini.",
      "The AI returned an unreadable format. Please try again.",
      502,
      "INVALID_RESPONSE"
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
      502,
      "INVALID_RESPONSE"
    );
  }

  return {
    data: validated.data,
    model: result.model,
    keySource: "GEMINI_API_KEY",
    usage: result.usage,
  };
}
