import { NextResponse } from "next/server";
import { handleApiError, requireAuthenticatedUser } from "@/lib/security/auth";
import { searchResearchProviders } from "@/lib/phase3/providers/research";
import type { ResearchSourceProvider } from "@/types/phase3";

export async function GET(request: Request) {
  try {
    await requireAuthenticatedUser();
    const { searchParams } = new URL(request.url);
    const query = (searchParams.get("q") ?? "").trim();
    if (query.length < 2) {
      return NextResponse.json(
        { error: "Enter at least 2 characters to search scholarly papers." },
        { status: 400 }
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
