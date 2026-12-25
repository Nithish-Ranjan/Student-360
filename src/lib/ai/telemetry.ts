export type AIServiceName = "JARVIS_AI" | "STUDENT_AI";

export interface ServiceTelemetry {
  requests: number;
  geminiCalls: number;
  localHandled: number;
  cacheHits: number;
  dedupHits: number;
  retries: number;
  errors: number;
  rateLimited: number;
  promptTokens: number;
  outputTokens: number;
  totalTokens: number;
}

function emptyServiceTelemetry(): ServiceTelemetry {
  return {
    requests: 0,
    geminiCalls: 0,
    localHandled: 0,
    cacheHits: 0,
    dedupHits: 0,
    retries: 0,
    errors: 0,
    rateLimited: 0,
    promptTokens: 0,
    outputTokens: 0,
    totalTokens: 0,
  };
}

/**
 * In-memory per-instance telemetry counters for AI optimization verification.
 * Strictly NEVER stores prompts, resume contents, user IDs, or API keys.
 */
class AITelemetryStore {
  private stats: Record<AIServiceName, ServiceTelemetry> = {
    JARVIS_AI: emptyServiceTelemetry(),
    STUDENT_AI: emptyServiceTelemetry(),
  };
  private startedAt = new Date().toISOString();

  recordRequest(service: AIServiceName) {
    this.stats[service].requests += 1;
  }

  recordLocalHandled(service: AIServiceName) {
    this.stats[service].localHandled += 1;
  }

  recordCacheHit(service: AIServiceName) {
    this.stats[service].cacheHits += 1;
  }

  recordDedupHit(service: AIServiceName) {
    this.stats[service].dedupHits += 1;
  }

  recordRetry(service: AIServiceName) {
    this.stats[service].retries += 1;
  }

  recordRateLimited(service: AIServiceName) {
    this.stats[service].rateLimited += 1;
  }

  recordError(service: AIServiceName) {
    this.stats[service].errors += 1;
  }

  recordGeminiCall(
    service: AIServiceName,
    usage?: { promptTokenCount?: number; candidatesTokenCount?: number; totalTokenCount?: number }
  ) {
    const s = this.stats[service];
    s.geminiCalls += 1;
    const prompt = Number(usage?.promptTokenCount ?? 0) || 0;
    const output = Number(usage?.candidatesTokenCount ?? 0) || 0;
    const total = Number(usage?.totalTokenCount ?? prompt + output) || 0;
    s.promptTokens += prompt;
    s.outputTokens += output;
    s.totalTokens += total;
  }

  snapshot() {
    const jarvis = { ...this.stats.JARVIS_AI };
    const student = { ...this.stats.STUDENT_AI };
    const totalRequests = jarvis.requests + student.requests;
    const totalGeminiCalls = jarvis.geminiCalls + student.geminiCalls;
    const totalAvoided =
      jarvis.localHandled +
      student.localHandled +
      jarvis.cacheHits +
      student.cacheHits +
      jarvis.dedupHits +
      student.dedupHits;
    return {
      startedAt: this.startedAt,
      services: {
        JARVIS_AI: jarvis,
        STUDENT_AI: student,
      },
      totals: {
        requests: totalRequests,
        geminiCalls: totalGeminiCalls,
        avoidedGeminiCalls: totalAvoided,
        promptTokens: jarvis.promptTokens + student.promptTokens,
        outputTokens: jarvis.outputTokens + student.outputTokens,
        totalTokens: jarvis.totalTokens + student.totalTokens,
      },
    };
  }

  reset() {
    this.stats = {
      JARVIS_AI: emptyServiceTelemetry(),
      STUDENT_AI: emptyServiceTelemetry(),
    };
    this.startedAt = new Date().toISOString();
  }
}

const globalForTelemetry = globalThis as unknown as {
  __student360AITelemetry?: AITelemetryStore;
};

export const aiTelemetry =
  globalForTelemetry.__student360AITelemetry ??
  (globalForTelemetry.__student360AITelemetry = new AITelemetryStore());
