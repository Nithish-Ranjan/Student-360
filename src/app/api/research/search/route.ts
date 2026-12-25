import { NextResponse } from "next/server";
import { handleApiError, requireAuthenticatedUser } from "@/lib/security/auth";
import {
  checkResearchSearchThrottle,
  searchResearchProviders,
} from "@/lib/phase3/providers/research";
import type { ResearchSourceProvider } from "@/types/phase3";

export async function GET(request: Request) {
  try {
    const { user } = await requireAuthenticatedUser();
    const { searchParams } = new URL(request.url);
    const query = (searchParams.get("q") ?? "").trim();
    if (query.length < 2) {
      return NextResponse.json(
        { error: "Enter at least 2 characters to search scholarly papers." },
        { status: 400 }
      );
    }

    const throttle = checkResearchSearchThrottle(user.id);
    if (!throttle.allowed) {
      return NextResponse.json(
        {
          error: `Scholarly search rate limit reached. Please wait ${throttle.retryAfterSeconds}s before searching again.`,
        },
        {
          status: 429,
          headers: { "Retry-After": String(throttle.retryAfterSeconds) },
        }
      );
    }

    const rawSources = (searchParams.get("sources") ?? "openalex,crossref,arxiv")
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter((s): s is ResearchSourceProvider =>
        s === "openalex" || s === "crossref" || s === "arxiv"
      );

    const result = await searchResearchProviders(
      query.slice(0, 200),
      rawSources.length > 0 ? rawSources : ["openalex", "crossref", "arxiv"]
    );

    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}
