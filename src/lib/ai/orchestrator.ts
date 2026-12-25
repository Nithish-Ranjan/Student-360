import { GoogleGenAI } from "@google/genai";
import { aiTelemetry, type AIServiceName } from "./telemetry.ts";

export interface AIServiceConfig {
  service: AIServiceName;
  priority: "high" | "background";
  model: string;
  maxOutputTokens: number;
  timeoutMs: number;
  maxRetries: number;
  temperature: number;
}

export class AIOrchestratorError extends Error {
  status: number;
  code:
    | "UNCONFIGURED"
    | "RATE_LIMITED"
    | "QUOTA_EXHAUSTED"
    | "CIRCUIT_OPEN"
    | "TIMEOUT"
    | "UNAVAILABLE"
    | "AUTH_ERROR"
    | "MODEL_NOT_FOUND"
    | "INVALID_RESPONSE"
    | "UPSTREAM_ERROR";
  userMessage: string;
  retryable: boolean;

  constructor(
    code: AIOrchestratorError["code"],
    message: string,
    userMessage: string,
    status = 502,
    retryable = false
  ) {
    super(message);
    this.name = "AIOrchestratorError";
    this.code = code;
    this.status = status;
    this.userMessage = userMessage;
    this.retryable = retryable;
  }
}

function normalizeModel(raw: string | undefined, fallback: string): string {
  const trimmed = raw?.trim();
  const chosen = trimmed && trimmed.length > 0 ? trimmed : fallback;
  return chosen.startsWith("models/") ? chosen.slice("models/".length) : chosen;
}

function getSharedApiKey(): string | null {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key || key.length < 10 || key.includes("your-")) return null;
  return key;
}

export function getServiceConfig(service: AIServiceName): AIServiceConfig {
  const defaultModel = normalizeModel(process.env.GEMINI_MODEL, "gemini-3.5-flash-lite");
  if (service === "JARVIS_AI") {
    return {
      service: "JARVIS_AI",
      priority: "high",
      model: normalizeModel(process.env.JARVIS_GEMINI_MODEL, defaultModel),
      maxOutputTokens: Number(process.env.JARVIS_MAX_OUTPUT_TOKENS) || 300,
      timeoutMs: 12_000,
      maxRetries: 2,
      temperature: 0.15,
    };
  }
  return {
    service: "STUDENT_AI",
    priority: "background",
    model: normalizeModel(process.env.STUDENT_AI_GEMINI_MODEL, defaultModel),
    maxOutputTokens: Number(process.env.STUDENT_AI_MAX_OUTPUT_TOKENS) || 1000,
    timeoutMs: 20_000,
    maxRetries: 2,
    temperature: 0.15,
  };
}

export interface GenerateTextRequest {
  service: AIServiceName;
  systemInstruction: string;
  prompt: string;
  responseMimeType?: "application/json" | "text/plain";
  maxOutputTokens?: number;
  temperature?: number;
  timeoutMs?: number;
  dedupKey?: string;
}

export interface GenerateTextResponse {
  text: string;
  model: string;
  service: AIServiceName;
  usage: {
    promptTokenCount: number;
    candidatesTokenCount: number;
    totalTokenCount: number;
  };
  deduplicated: boolean;
}

interface QueuedTask {
  service: AIServiceName;
  priority: number; // 0 = high (JARVIS_AI), 1 = background (STUDENT_AI)
  enqueuedAt: number;
  run: () => void;
}

/**
 * Centralized single-key Gemini Orchestrator designed for a FREE API budget:
 * - Single GoogleGenAI client shared across JARVIS_AI & STUDENT_AI
 * - Per-server-instance in-memory sliding-window RPM limiter (default 10 RPM for free tier)
 *   NOTE: In-memory limits & telemetry are scoped to ONE server instance; in multi-instance
 *   serverless deployments (e.g. Vercel), they are NOT globally enforced across instances.
 * - Priority queue: JARVIS_AI always executes ahead of STUDENT_AI
 * - Controlled concurrency (1 slot reserved for JARVIS_AI while background runs)
 * - Request timeouts, bounded exponential backoff + jitter on transient 503/500/429 bursts
 * - Zero retries on exhausted quota (QUOTA_EXHAUSTED) so local fallbacks respond immediately
 * - In-flight request deduplication for identical concurrent calls
 * - Fast-fail circuit breaker (30s cooldown after 3 transient outages; 60s on quota exhaustion)
 */
export class CentralAIOrchestrator {
  private client: GoogleGenAI | null = null;
  private cachedKey: string | null = null;

  private readonly maxRpm: number;
  private readonly maxConcurrent: number;
  private readonly windowMs = 60_000;
  private callTimestamps: number[] = [];

  private activeTotal = 0;
  private activeBackground = 0;
  private highQueue: QueuedTask[] = [];
  private bgQueue: QueuedTask[] = [];

  private inFlight = new Map<string, Promise<GenerateTextResponse>>();

  private consecutiveFailures = 0;
  private circuitOpenUntil = 0;
  private readonly circuitThreshold = 3;
  private readonly circuitCooldownMs = 30_000;

  private drainTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(options?: { maxRpm?: number; maxConcurrent?: number }) {
    this.maxRpm = options?.maxRpm ?? (Number(process.env.GEMINI_MAX_RPM) || 10);
    this.maxConcurrent = options?.maxConcurrent ?? 2;
  }

  private getClient(): GoogleGenAI {
    const key = getSharedApiKey();
    if (!key) {
      throw new AIOrchestratorError(
        "UNCONFIGURED",
        "GEMINI_API_KEY is not configured.",
        "Gemini AI is not configured on the server. Local features remain available.",
        503,
        false
      );
    }
    if (!this.client || this.cachedKey !== key) {
      this.client = new GoogleGenAI({ apiKey: key });
      this.cachedKey = key;
    }
    return this.client;
  }

  isConfigured(): boolean {
    return getSharedApiKey() !== null;
  }

  isCircuitOpen(): boolean {
    return Date.now() < this.circuitOpenUntil;
  }

  getHealthSnapshot() {
    this.pruneTimestamps();
    return {
      configured: this.isConfigured(),
      keyStrategy: "single_shared_GEMINI_API_KEY",
      rateLimit: {
        scope: "per_server_instance_in_memory",
        maxRpm: this.maxRpm,
        usedLastMinute: this.callTimestamps.length,
        remainingThisMinute: Math.max(0, this.maxRpm - this.callTimestamps.length),
      },
      concurrency: {
        maxConcurrent: this.maxConcurrent,
        activeTotal: this.activeTotal,
        activeBackground: this.activeBackground,
      },
      queues: {
        jarvisHighPriority: this.highQueue.length,
        studentBackground: this.bgQueue.length,
      },
      circuitBreaker: {
        open: this.isCircuitOpen(),
        consecutiveFailures: this.consecutiveFailures,
        retryAfterMs: Math.max(0, this.circuitOpenUntil - Date.now()),
      },
      configs: {
        JARVIS_AI: getServiceConfig("JARVIS_AI"),
        STUDENT_AI: getServiceConfig("STUDENT_AI"),
      },
      telemetry: aiTelemetry.snapshot(),
    };
  }

  private pruneTimestamps() {
    const cutoff = Date.now() - this.windowMs;
    while (this.callTimestamps.length > 0 && this.callTimestamps[0]! < cutoff) {
      this.callTimestamps.shift();
    }
  }

  private nextSlotDelayMs(): number {
    this.pruneTimestamps();
    if (this.callTimestamps.length < this.maxRpm) return 0;
    const oldest = this.callTimestamps[0]!;
    return Math.max(50, oldest + this.windowMs - Date.now() + 25);
  }

  private scheduleDrain(delayMs: number) {
    if (this.drainTimer) return;
    this.drainTimer = setTimeout(() => {
      this.drainTimer = null;
      this.drain();
    }, delayMs);
  }

  private drain() {
    while (this.activeTotal < this.maxConcurrent) {
      const waitMs = this.nextSlotDelayMs();
      if (waitMs > 0) {
        this.scheduleDrain(waitMs);
        return;
      }

      // Always dequeue high-priority JARVIS_AI first!
      let next: QueuedTask | undefined;
      if (this.highQueue.length > 0) {
        next = this.highQueue.shift();
      } else if (
        this.bgQueue.length > 0 &&
        this.activeBackground < Math.max(1, this.maxConcurrent - 1)
      ) {
        // Reserve 1 concurrency slot for JARVIS_AI when background tasks run
        next = this.bgQueue.shift();
      }

      if (!next) return;

      this.callTimestamps.push(Date.now());
      this.activeTotal += 1;
      if (next.priority === 1) this.activeBackground += 1;
      next.run();
    }
  }

  private enqueue<T>(service: AIServiceName, fn: () => Promise<T>): Promise<T> {
    const priority = service === "JARVIS_AI" ? 0 : 1;
    return new Promise<T>((resolve, reject) => {
      const task: QueuedTask = {
        service,
        priority,
        enqueuedAt: Date.now(),
        run: () => {
          fn()
            .then(resolve, reject)
            .finally(() => {
              this.activeTotal = Math.max(0, this.activeTotal - 1);
              if (priority === 1) {
                this.activeBackground = Math.max(0, this.activeBackground - 1);
              }
              this.drain();
            });
        },
      };

      if (priority === 0) {
        this.highQueue.push(task);
      } else {
        this.bgQueue.push(task);
      }
      this.drain();
    });
  }

  private mapError(err: unknown, model: string): AIOrchestratorError {
    if (err instanceof AIOrchestratorError) return err;
    const status =
      typeof err === "object" && err !== null && "status" in err
        ? Number((err as { status?: unknown }).status)
        : 502;
    const msg = err instanceof Error ? err.message : "Upstream Gemini error";

    if (msg === "REQUEST_TIMEOUT") {
      return new AIOrchestratorError(
        "TIMEOUT",
        "Gemini request timed out.",
        "Gemini took too long to respond. Showing local results where available.",
        504,
        true
      );
    }
    if (status === 429) {
      const lowerMsg = msg.toLowerCase();
      const isHardQuota =
        lowerMsg.includes("exceeded your current quota") ||
        lowerMsg.includes("resource_exhausted") ||
        lowerMsg.includes("perday") ||
        lowerMsg.includes("daily limit") ||
        lowerMsg.includes("quota exceeded");
      if (isHardQuota) {
        return new AIOrchestratorError(
          "QUOTA_EXHAUSTED",
          "Gemini API quota exhausted.",
          "Gemini quota is exhausted for now. Using local processing without retrying.",
          429,
          false
        );
      }
      return new AIOrchestratorError(
        "RATE_LIMITED",
        "Gemini free-tier rate limit reached.",
        "Gemini rate limit reached temporarily. Please wait a moment before retrying.",
        429,
        true
      );
    }
    if (status === 503) {
      return new AIOrchestratorError(
        "UNAVAILABLE",
        "Gemini temporarily unavailable.",
        "Gemini is currently experiencing high demand. Using local processing where possible.",
        503,
        true
      );
    }
    if (status === 404 || msg.toLowerCase().includes("not found")) {
      return new AIOrchestratorError(
        "MODEL_NOT_FOUND",
        `Gemini model "${model}" is unavailable.`,
        `Configured Gemini model "${model}" is unavailable. Update GEMINI_MODEL on the server.`,
        502,
        false
      );
    }
    if (status === 401 || status === 403) {
      return new AIOrchestratorError(
        "AUTH_ERROR",
        "Gemini API key was rejected.",
        "Gemini authentication failed. Check GEMINI_API_KEY on the server.",
        502,
        false
      );
    }
    if (status >= 500) {
      return new AIOrchestratorError(
        "UPSTREAM_ERROR",
        "Gemini upstream server error.",
        "Gemini returned a temporary server error.",
        502,
        true
      );
    }
    return new AIOrchestratorError(
      "UPSTREAM_ERROR",
      msg.slice(0, 200),
      "Unable to complete the Gemini request right now.",
      502,
      false
    );
  }

  private async runWithTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
    let timer: ReturnType<typeof setTimeout> | null = null;
    try {
      return await Promise.race([
        promise,
        new Promise<T>((_, reject) => {
          timer = setTimeout(() => reject(new Error("REQUEST_TIMEOUT")), timeoutMs);
        }),
      ]);
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  async generate(
    request: GenerateTextRequest,
    customRunner?: (cfg: AIServiceConfig) => Promise<{
      text: string;
      usage?: { promptTokenCount?: number; candidatesTokenCount?: number; totalTokenCount?: number };
    }>
  ): Promise<GenerateTextResponse> {
    aiTelemetry.recordRequest(request.service);

    if (this.isCircuitOpen()) {
      aiTelemetry.recordError(request.service);
      throw new AIOrchestratorError(
        "CIRCUIT_OPEN",
        "Gemini circuit breaker is temporarily open after repeated transient failures.",
        "Gemini is temporarily paused after repeated outages. Local features remain active; please try again shortly.",
        503,
        false
      );
    }

    if (!customRunner && !this.isConfigured()) {
      throw new AIOrchestratorError(
        "UNCONFIGURED",
        "GEMINI_API_KEY is not configured.",
        "Gemini AI is not configured on the server. Local features remain available.",
        503,
        false
      );
    }

    const dedupKey = request.dedupKey ? `${request.service}:${request.dedupKey}` : null;
    if (dedupKey) {
      const existing = this.inFlight.get(dedupKey);
      if (existing) {
        aiTelemetry.recordDedupHit(request.service);
        const res = await existing;
        return { ...res, deduplicated: true };
      }
    }

    const cfg = getServiceConfig(request.service);
    const effectiveMaxTokens = Math.min(
      request.maxOutputTokens ?? cfg.maxOutputTokens,
      2048
    );
    const effectiveTimeout = request.timeoutMs ?? cfg.timeoutMs;
    const effectiveTemp = request.temperature ?? cfg.temperature;

    const promise = this.enqueue(request.service, async () => {
      let attempt = 0;
      let lastError: AIOrchestratorError | null = null;

      while (attempt <= cfg.maxRetries) {
        try {
          let rawText = "";
          let usage = {
            promptTokenCount: 0,
            candidatesTokenCount: 0,
            totalTokenCount: 0,
          };

          if (customRunner) {
            const out = await this.runWithTimeout(customRunner(cfg), effectiveTimeout);
            rawText = out.text;
            usage = {
              promptTokenCount: out.usage?.promptTokenCount ?? 0,
              candidatesTokenCount: out.usage?.candidatesTokenCount ?? 0,
              totalTokenCount: out.usage?.totalTokenCount ?? 0,
            };
          } else {
            const ai = this.getClient();
            const response = await this.runWithTimeout(
              ai.models.generateContent({
                model: cfg.model,
                contents: request.prompt,
                config: {
                  systemInstruction: request.systemInstruction,
                  responseMimeType: request.responseMimeType ?? "application/json",
                  temperature: effectiveTemp,
                  maxOutputTokens: effectiveMaxTokens,
                },
              }),
              effectiveTimeout
            );
            rawText = response.text?.trim() ?? "";
            const meta = response.usageMetadata;
            usage = {
              promptTokenCount: Number(meta?.promptTokenCount ?? 0) || 0,
              candidatesTokenCount: Number(meta?.candidatesTokenCount ?? 0) || 0,
              totalTokenCount: Number(meta?.totalTokenCount ?? 0) || 0,
            };
          }

          if (!rawText) {
            throw new AIOrchestratorError(
              "INVALID_RESPONSE",
              "Empty Gemini response.",
              "Gemini returned an empty response.",
              502,
              false
            );
          }

          // Success resets circuit breaker
          this.consecutiveFailures = 0;
          this.circuitOpenUntil = 0;
          aiTelemetry.recordGeminiCall(request.service, usage);

          return {
            text: rawText,
            model: cfg.model,
            service: request.service,
            usage,
            deduplicated: false,
          };
        } catch (err) {
          const mapped = this.mapError(err, cfg.model);
          lastError = mapped;

          if (mapped.code === "RATE_LIMITED" || mapped.code === "QUOTA_EXHAUSTED") {
            aiTelemetry.recordRateLimited(request.service);
          }

          // Hard quota exhaustion opens circuit breaker immediately and NEVER retries!
          if (mapped.code === "QUOTA_EXHAUSTED") {
            this.consecutiveFailures = this.circuitThreshold;
            this.circuitOpenUntil = Date.now() + 60_000;
            aiTelemetry.recordError(request.service);
            throw mapped;
          }

          // Cap short-term 429 retries at 1 attempt to avoid hammering the free tier
          const maxAllowedAttempts = mapped.code === "RATE_LIMITED" ? Math.min(1, cfg.maxRetries) : cfg.maxRetries;
          const shouldRetry = mapped.retryable && attempt < maxAllowedAttempts;
          if (shouldRetry) {
            attempt += 1;
            aiTelemetry.recordRetry(request.service);
            // Bounded exponential backoff + random jitter
            const base = mapped.code === "RATE_LIMITED" ? 1200 : 600;
            const jitter = Math.floor(Math.random() * 350);
            const waitMs = Math.min(6000, base * Math.pow(2, attempt - 1) + jitter);
            await new Promise((r) => setTimeout(r, waitMs));
            continue;
          }

          // Record transient outage toward circuit breaker
          if (mapped.retryable) {
            this.consecutiveFailures += 1;
            if (this.consecutiveFailures >= this.circuitThreshold) {
              this.circuitOpenUntil = Date.now() + this.circuitCooldownMs;
            }
          }
          aiTelemetry.recordError(request.service);
          throw mapped;
        }
      }

      throw (
        lastError ??
        new AIOrchestratorError(
          "UPSTREAM_ERROR",
          "Exhausted retries.",
          "Gemini is temporarily unavailable.",
          503,
          false
        )
      );
    });

    if (dedupKey) {
      this.inFlight.set(dedupKey, promise);
      promise.finally(() => {
        if (this.inFlight.get(dedupKey) === promise) {
          this.inFlight.delete(dedupKey);
        }
      });
    }

    return promise;
  }
}

const globalForOrchestrator = globalThis as unknown as {
  __student360AIOrchestrator?: CentralAIOrchestrator;
};

export const aiOrchestrator =
  globalForOrchestrator.__student360AIOrchestrator ??
  (globalForOrchestrator.__student360AIOrchestrator = new CentralAIOrchestrator());
