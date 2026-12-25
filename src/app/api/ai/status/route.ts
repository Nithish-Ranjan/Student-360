import { NextResponse } from "next/server";
import { handleApiError, requireAuthenticatedUser } from "@/lib/security/auth";
import { aiOrchestrator } from "@/lib/ai/orchestrator";

/**
 * Safe read-only AI orchestration health & token telemetry endpoint.
 * Never exposes API keys, prompts, resume contents, or user identifiers.
 */
export async function GET() {
  try {
    await requireAuthenticatedUser();
    return NextResponse.json(aiOrchestrator.getHealthSnapshot());
  } catch (error) {
    return handleApiError(error);
  }
}
