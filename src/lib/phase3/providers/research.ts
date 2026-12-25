import type { ExternalResearchPaper, ResearchSourceProvider } from "@/types/phase3";

/**
 * Real scholarly discovery provider adapters (OpenAlex, Crossref, arXiv).
 * - Zero API keys required for polite-pool / public endpoints.
 * - Strict timeouts so slow providers never stall the page.
 * - ZERO fabricated papers, citations, authors, DOIs, or publication dates.
 * - Always reports per-provider errors honestly.
 */

export interface ResearchSearchResult {
  papers: ExternalResearchPaper[];
  providerStatuses: {
    provider: ResearchSourceProvider;
    ok: boolean;
    count: number;
    error?: string;
  }[];
}

function reconstructOpenAlexAbstract(
  invIndex: Record<string, number[]> | null | undefined
): string | null {
  if (!invIndex || typeof invIndex !== "object") return null;
  const words: [number, string][] = [];
  for (const [word, positions] of Object.entries(invIndex)) {
    if (!Array.isArray(positions)) continue;
    for (const pos of positions) {
      words.push([pos, word]);
    }
  }
  if (words.length === 0) return null;
  words.sort((a, b) => a[0] - b[0]);
  return words.map((w) => w[1]).join(" ").slice(0, 2200);
}

async function fetchWithTimeout(url: string, timeoutMs = 8000): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      signal: controller.signal,
      headers: {
        "User-Agent": "STUDENT-360/1.0 (https://github.com/; mailto:noreply@student360.local)",
      },
      cache: "no-store",
    });
  } finally {
    clearTimeout(timer);
  }
}

export async function searchOpenAlex(query: string, limit = 8): Promise<ExternalResearchPaper[]> {
  const url = `https://api.openalex.org/works?search=${encodeURIComponent(query)}&per-page=${Math.min(limit, 15)}&sort=relevance_score:desc`;
  const res = await fetchWithTimeout(url);
  if (!res.ok) throw new Error(`OpenAlex HTTP ${res.status}`);
  const json = (await res.json()) as {
    results?: Array<{
      id?: string;
      doi?: string | null;
      title?: string;
      publication_date?: string | null;
      cited_by_count?: number;
      authorships?: Array<{ author?: { display_name?: string } }>;
      primary_location?: { source?: { display_name?: string }; landing_page_url?: string };
      open_access?: { is_oa?: boolean; oa_url?: string | null };
      abstract_inverted_index?: Record<string, number[]> | null;
    }>;
  };
  const now = new Date().toISOString();
  return (json.results ?? [])
    .filter((item) => Boolean(item.title && item.id))
    .map((item) => {
      const doiClean = item.doi ? item.doi.replace(/^https?:\/\/doi\.org\//i, "") : null;
      const sourceUrl =
        item.primary_location?.landing_page_url ||
        (doiClean ? `https://doi.org/${doiClean}` : item.id!);
      return {
        source_provider: "openalex" as const,
        external_id: item.id!,
        doi: doiClean,
        title: item.title!.trim(),
        authors: (item.authorships ?? [])
          .map((a) => a.author?.display_name ?? "")
          .filter(Boolean)
          .slice(0, 12),
        abstract: reconstructOpenAlexAbstract(item.abstract_inverted_index),
        published_date: item.publication_date ?? null,
        venue: item.primary_location?.source?.display_name ?? null,
        citation_count: typeof item.cited_by_count === "number" ? item.cited_by_count : null,
        is_open_access: Boolean(item.open_access?.is_oa),
        open_access_url: item.open_access?.oa_url ?? null,
        source_url: /^https?:\/\//i.test(sourceUrl) ? sourceUrl : `https://openalex.org/`,
        retrieved_at: now,
      };
    });
}

export async function searchCrossref(query: string, limit = 6): Promise<ExternalResearchPaper[]> {
  const url = `https://api.crossref.org/works?query=${encodeURIComponent(query)}&rows=${Math.min(limit, 12)}`;
  const res = await fetchWithTimeout(url);
  if (!res.ok) throw new Error(`Crossref HTTP ${res.status}`);
  const json = (await res.json()) as {
    message?: {
      items?: Array<{
        DOI?: string;
        title?: string[];
        author?: Array<{ given?: string; family?: string }>;
        abstract?: string;
        "container-title"?: string[];
        "is-referenced-by-count"?: number;
        published?: { "date-parts"?: number[][] };
        URL?: string;
      }>;
    };
  };
  const now = new Date().toISOString();
  return (json.message?.items ?? [])
    .filter((item) => Boolean(item.DOI && item.title?.[0]))
    .map((item) => {
      const dateParts = item.published?.["date-parts"]?.[0];
      const pubDate =
        dateParts && dateParts.length > 0
          ? dateParts.map((n) => String(n).padStart(2, "0")).join("-")
          : null;
      const cleanAbstract = item.abstract
        ? item.abstract.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 2200)
        : null;
      return {
        source_provider: "crossref" as const,
        external_id: item.DOI!,
        doi: item.DOI!,
        title: item.title![0]!.trim(),
        authors: (item.author ?? [])
          .map((a) => [a.given, a.family].filter(Boolean).join(" ").trim())
          .filter(Boolean)
          .slice(0, 12),
        abstract: cleanAbstract,
        published_date: pubDate,
        venue: item["container-title"]?.[0] ?? null,
        citation_count:
          typeof item["is-referenced-by-count"] === "number"
            ? item["is-referenced-by-count"]
            : null,
        is_open_access: false,
        open_access_url: null,
        source_url: item.URL && /^https?:\/\//i.test(item.URL) ? item.URL : `https://doi.org/${item.DOI!}`,
        retrieved_at: now,
      };
    });
}

function decodeXmlEntities(text: string): string {
  return text
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

export async function searchArxiv(query: string, limit = 6): Promise<ExternalResearchPaper[]> {
  const url = `https://export.arxiv.org/api/query?search_query=all:${encodeURIComponent(query)}&start=0&max_results=${Math.min(limit, 12)}`;
  const res = await fetchWithTimeout(url);
  if (!res.ok) throw new Error(`arXiv HTTP ${res.status}`);
  const xml = await res.text();
  const entries = xml.match(/<entry>[\s\S]*?<\/entry>/g) ?? [];
  const now = new Date().toISOString();

  return entries
    .map((block): ExternalResearchPaper | null => {
      const idMatch = block.match(/<id>([\s\S]*?)<\/id>/);
      const titleMatch = block.match(/<title>([\s\S]*?)<\/title>/);
      const summaryMatch = block.match(/<summary>([\s\S]*?)<\/summary>/);
      const publishedMatch = block.match(/<published>([\s\S]*?)<\/published>/);
      const authorMatches = Array.from(block.matchAll(/<name>([\s\S]*?)<\/name>/g));
      const pdfMatch = block.match(/<link[^>]+title="pdf"[^>]+href="([^"]+)"/i);
      if (!idMatch?.[1] || !titleMatch?.[1]) return null;
      const rawId = idMatch[1].trim();
      return {
        source_provider: "arxiv",
        external_id: rawId,
        doi: null,
        title: decodeXmlEntities(titleMatch[1]),
        authors: authorMatches.map((m) => decodeXmlEntities(m[1] ?? "")).filter(Boolean).slice(0, 12),
        abstract: summaryMatch?.[1] ? decodeXmlEntities(summaryMatch[1]).slice(0, 2200) : null,
        published_date: publishedMatch?.[1]?.trim().slice(0, 10) ?? null,
        venue: "arXiv Preprint",
        citation_count: null,
        is_open_access: true,
        open_access_url: pdfMatch?.[1] ?? rawId.replace("/abs/", "/pdf/"),
        source_url: rawId,
        retrieved_at: now,
      };
    })
    .filter((p): p is ExternalResearchPaper => p !== null);
}

export async function searchResearchProviders(
  query: string,
  sources: ResearchSourceProvider[] = ["openalex", "crossref", "arxiv"]
): Promise<ResearchSearchResult> {
  const uniqueSources = Array.from(
    new Set(sources.filter((s) => s === "openalex" || s === "crossref" || s === "arxiv"))
  );
  const statuses: ResearchSearchResult["providerStatuses"] = [];
  const allPapers: ExternalResearchPaper[] = [];

  const settled = await Promise.allSettled(
    uniqueSources.map(async (src) => {
      if (src === "openalex") return { src, items: await searchOpenAlex(query) };
      if (src === "crossref") return { src, items: await searchCrossref(query) };
      return { src, items: await searchArxiv(query) };
    })
  );

  for (let i = 0; i < settled.length; i++) {
    const res = settled[i]!;
    const provider = uniqueSources[i]!;
    if (res.status === "fulfilled") {
      statuses.push({ provider, ok: true, count: res.value.items.length });
      allPapers.push(...res.value.items);
    } else {
      statuses.push({
        provider,
        ok: false,
        count: 0,
        error: res.reason instanceof Error ? res.reason.message : "Provider unavailable",
      });
    }
  }

  // Deduplicate by normalized DOI or title
  const seen = new Set<string>();
  const deduped: ExternalResearchPaper[] = [];
  for (const paper of allPapers) {
    const key = paper.doi
      ? `doi:${paper.doi.toLowerCase()}`
      : `title:${paper.title.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 80)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    deduped.push(paper);
  }

  return { papers: deduped, providerStatuses: statuses };
}
