import type { ExternalResearchPaper, ResearchSourceProvider } from "../../../types/phase3.ts";

/**
 * Hardened scholarly discovery provider adapters (OpenAlex, Crossref, arXiv).
 * - Zero API keys required for public/polite endpoints.
 * - Complete response-body timeout (AbortController stays armed until JSON/XML read finishes).
 * - Per-server-instance in-memory short-lived result cache (10 min TTL).
 * - In-flight duplicate request suppression across identical concurrent searches.
 * - Per-user sliding-window search throttling (10 searches/min, in-memory per instance).
 * - Provider-specific error messages (429, 5xx, timeout, parse failure).
 * - ZERO fabricated papers, citations, authors, DOIs, or publication dates.
 */

export interface ProviderStatus {
  provider: ResearchSourceProvider;
  ok: boolean;
  count: number;
  error?: string;
}

export interface ResearchSearchResult {
  papers: ExternalResearchPaper[];
  providerStatuses: ProviderStatus[];
  cached: boolean;
  deduplicated: boolean;
  cacheScope: "per_server_instance_in_memory";
}

const CACHE_TTL_MS = 10 * 60 * 1000;
const USER_WINDOW_MS = 60 * 1000;
const USER_MAX_SEARCHES_PER_MIN = 10;
const REQUEST_TIMEOUT_MS = 8500;
const MAX_CACHE_ENTRIES = 100;
const USER_AGENT = "STUDENT-360/1.0 (+https://github.com/student-360; scholarly-search)";

const resultCache = new Map<string, { expiresAt: number; result: Omit<ResearchSearchResult, "cached" | "deduplicated"> }>();
const inFlightSearches = new Map<string, Promise<Omit<ResearchSearchResult, "cached" | "deduplicated">>>();
const userSearchLog = new Map<string, number[]>();

export function checkResearchSearchThrottle(userId: string): { allowed: boolean; retryAfterSeconds: number } {
  const now = Date.now();
  const cutoff = now - USER_WINDOW_MS;
  const recent = (userSearchLog.get(userId) ?? []).filter((ts) => ts >= cutoff);
  if (recent.length >= USER_MAX_SEARCHES_PER_MIN) {
    const oldest = recent[0]!;
    const retryAfterSeconds = Math.max(1, Math.ceil((oldest + USER_WINDOW_MS - now) / 1000));
    userSearchLog.set(userId, recent);
    return { allowed: false, retryAfterSeconds };
  }
  recent.push(now);
  userSearchLog.set(userId, recent);
  return { allowed: true, retryAfterSeconds: 0 };
}

export function resetResearchCachesForTesting() {
  resultCache.clear();
  inFlightSearches.clear();
  userSearchLog.clear();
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

/**
 * Fetches a URL AND reads its entire body as JSON or text inside ONE timeout scope.
 */
async function fetchBodyWithTimeout<T>(
  url: string,
  mode: "json" | "text",
  providerLabel: string,
  timeoutMs = REQUEST_TIMEOUT_MS,
  customFetch: typeof fetch = fetch
): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await customFetch(url, {
      signal: controller.signal,
      headers: { "User-Agent": USER_AGENT, Accept: mode === "json" ? "application/json" : "application/atom+xml,text/xml,*/*" },
      cache: "no-store",
    });
    if (res.status === 429) {
      throw new Error(`${providerLabel} rate limit reached (HTTP 429). Try again shortly.`);
    }
    if (res.status >= 500) {
      throw new Error(`${providerLabel} is temporarily unavailable (HTTP ${res.status}).`);
    }
    if (!res.ok) {
      throw new Error(`${providerLabel} returned HTTP ${res.status}.`);
    }
    if (mode === "json") {
      try {
        return (await res.json()) as T;
      } catch {
        throw new Error(`${providerLabel} returned malformed JSON.`);
      }
    }
    return (await res.text()) as T;
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      throw new Error(`${providerLabel} timed out after ${Math.round(timeoutMs / 1000)}s (including body read).`);
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

export async function searchOpenAlex(
  query: string,
  limit = 8,
  customFetch?: typeof fetch
): Promise<ExternalResearchPaper[]> {
  const url = `https://api.openalex.org/works?search=${encodeURIComponent(query)}&per-page=${Math.min(limit, 15)}&sort=relevance_score:desc`;
  const json = await fetchBodyWithTimeout<{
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
  }>(url, "json", "OpenAlex", REQUEST_TIMEOUT_MS, customFetch);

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

export async function searchCrossref(
  query: string,
  limit = 6,
  customFetch?: typeof fetch
): Promise<ExternalResearchPaper[]> {
  const url = `https://api.crossref.org/works?query=${encodeURIComponent(query)}&rows=${Math.min(limit, 12)}`;
  const json = await fetchBodyWithTimeout<{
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
  }>(url, "json", "Crossref", REQUEST_TIMEOUT_MS, customFetch);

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

export async function searchArxiv(
  query: string,
  limit = 6,
  customFetch?: typeof fetch
): Promise<ExternalResearchPaper[]> {
  const url = `https://export.arxiv.org/api/query?search_query=all:${encodeURIComponent(query)}&start=0&max_results=${Math.min(limit, 12)}`;
  const xml = await fetchBodyWithTimeout<string>(url, "text", "arXiv", REQUEST_TIMEOUT_MS, customFetch);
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
  sources: ResearchSourceProvider[] = ["openalex", "crossref", "arxiv"],
  options?: { customFetch?: typeof fetch; skipCache?: boolean }
): Promise<ResearchSearchResult> {
  const uniqueSources = Array.from(
    new Set(sources.filter((s) => s === "openalex" || s === "crossref" || s === "arxiv"))
  ).sort();
  const cacheKey = `${uniqueSources.join(",")}::${query.trim().toLowerCase().replace(/\s+/g, " ")}`;

  // 1. Short-lived cache check
  if (!options?.skipCache) {
    const cached = resultCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return { ...cached.result, cached: true, deduplicated: false };
    }
  }

  // 2. Duplicate in-flight suppression
  const existing = inFlightSearches.get(cacheKey);
  if (existing) {
    const shared = await existing;
    return { ...shared, cached: false, deduplicated: true };
  }

  const runPromise = (async () => {
    const statuses: ProviderStatus[] = [];
    const allPapers: ExternalResearchPaper[] = [];

    const settled = await Promise.allSettled(
      uniqueSources.map(async (src) => {
        if (src === "openalex") return { src, items: await searchOpenAlex(query, 8, options?.customFetch) };
        if (src === "crossref") return { src, items: await searchCrossref(query, 6, options?.customFetch) };
        return { src, items: await searchArxiv(query, 6, options?.customFetch) };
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
          error: res.reason instanceof Error ? res.reason.message : `${provider} unavailable`,
        });
      }
    }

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

    const payload = {
      papers: deduped,
      providerStatuses: statuses,
      cacheScope: "per_server_instance_in_memory" as const,
    };

    // Only cache when at least one provider responded successfully (don't pin total outages!)
    if (!options?.skipCache && statuses.some((s) => s.ok)) {
      if (resultCache.size >= MAX_CACHE_ENTRIES) {
        const firstKey = resultCache.keys().next().value;
        if (firstKey) resultCache.delete(firstKey);
      }
      resultCache.set(cacheKey, { expiresAt: Date.now() + CACHE_TTL_MS, result: payload });
    }

    return payload;
  })();

  inFlightSearches.set(cacheKey, runPromise);
  try {
    const out = await runPromise;
    return { ...out, cached: false, deduplicated: false };
  } finally {
    if (inFlightSearches.get(cacheKey) === runPromise) {
      inFlightSearches.delete(cacheKey);
    }
  }
}
