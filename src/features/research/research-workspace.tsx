"use client";

import * as React from "react";
import {
  Bookmark,
  BookOpen,
  ExternalLink,
  FlaskConical,
  Lightbulb,
  Plus,
  Search,
  Sparkles,
  Trash2,
} from "lucide-react";
import type {
  ExternalResearchPaper,
  ResearchCollection,
  ResearchIdea,
  SavedResearchPaper,
} from "@/types/phase3";
import { TabsBar } from "@/components/ui/tabs";
import { Modal } from "@/components/ui/modal";
import {
  Badge,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/input";
import { Alert, EmptyState } from "@/components/ui/alert";
import { parseCommaList } from "@/utils/cn";

export function ResearchWorkspace({
  initialPapers,
  initialCollections,
  initialIdeas,
  initialQuery,
  migrationWarning,
}: {
  initialPapers: SavedResearchPaper[];
  initialCollections: ResearchCollection[];
  initialIdeas: ResearchIdea[];
  initialQuery?: string;
  migrationWarning: string | null;
}) {
  const [tab, setTab] = React.useState<"discover" | "library" | "ideas">("discover");
  const [query, setQuery] = React.useState(initialQuery ?? "");
  const [searching, setSearching] = React.useState(false);
  const [results, setResults] = React.useState<ExternalResearchPaper[]>([]);
  const [providerStatuses, setProviderStatuses] = React.useState<
    Array<{ provider: string; ok: boolean; count: number; error?: string }>
  >([]);
  const [papers, setPapers] = React.useState<SavedResearchPaper[]>(initialPapers);
  const [collections, setCollections] =
    React.useState<ResearchCollection[]>(initialCollections);
  const [ideas, setIdeas] = React.useState<ResearchIdea[]>(initialIdeas);
  const [notice, setNotice] = React.useState<{ variant: "success" | "danger"; text: string } | null>(null);
  const [summarizingId, setSummarizingId] = React.useState<string | null>(null);

  const [newColName, setNewColName] = React.useState("");
  const [ideaTitle, setIdeaTitle] = React.useState("");
  const [ideaDesc, setIdeaDesc] = React.useState("");
  const [ideaTags, setIdeaTags] = React.useState("");
  const [noteDrafts, setNoteDrafts] = React.useState<Record<string, string>>({});
  const [sharePaper, setSharePaper] = React.useState<SavedResearchPaper | null>(null);
  const [shareIdea, setShareIdea] = React.useState<ResearchIdea | null>(null);
  const [copiedNotice, setCopiedNotice] = React.useState<string | null>(null);

  async function handleSearch(e?: React.FormEvent) {
    if (e) e.preventDefault();
    if (query.trim().length < 2) return;
    setSearching(true);
    setNotice(null);
    try {
      const res = await fetch(`/api/research/search?q=${encodeURIComponent(query.trim())}`);
      const json = (await res.json().catch(() => ({}))) as {
        papers?: ExternalResearchPaper[];
        providerStatuses?: typeof providerStatuses;
        error?: string;
      };
      if (!res.ok) {
        setNotice({ variant: "danger", text: json.error ?? "Scholarly search failed." });
        return;
      }
      setResults(json.papers ?? []);
      setProviderStatuses(json.providerStatuses ?? []);
    } finally {
      setSearching(false);
    }
  }

  async function handleSavePaper(paper: ExternalResearchPaper) {
    const res = await fetch("/api/research/papers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(paper),
    });
    const json = (await res.json().catch(() => ({}))) as {
      paper?: SavedResearchPaper;
      error?: string;
    };
    if (!res.ok || !json.paper) {
      setNotice({ variant: "danger", text: json.error ?? "Could not save paper." });
      return;
    }
    setPapers((prev) => [json.paper!, ...prev.filter((p) => p.id !== json.paper!.id)]);
    setNotice({ variant: "success", text: `Saved "${paper.title.slice(0, 60)}" to your Reading List.` });
  }

  async function handleSummarize(paperId: string) {
    setSummarizingId(paperId);
    setNotice(null);
    try {
      const res = await fetch(`/api/research/papers/${paperId}/summarize`, { method: "POST" });
      const json = (await res.json().catch(() => ({}))) as {
        paper?: SavedResearchPaper;
        error?: string;
      };
      if (!res.ok || !json.paper) {
        setNotice({ variant: "danger", text: json.error ?? "AI explanation unavailable right now." });
        return;
      }
      setPapers((prev) => prev.map((p) => (p.id === paperId ? json.paper! : p)));
      setNotice({ variant: "success", text: "AI-generated explanation saved (grounded in retrieved abstract)." });
    } finally {
      setSummarizingId(null);
    }
  }

  async function handleUpdatePaper(
    id: string,
    patch: { reading_status?: SavedResearchPaper["reading_status"]; collection_id?: string | null; notes?: string }
  ) {
    const res = await fetch(`/api/research/papers/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
    const json = (await res.json().catch(() => ({}))) as { paper?: SavedResearchPaper };
    if (res.ok && json.paper) {
      setPapers((prev) => prev.map((p) => (p.id === id ? json.paper! : p)));
      setNotice({ variant: "success", text: "Paper updated." });
    }
  }

  async function handleCreateCollection(e: React.FormEvent) {
    e.preventDefault();
    if (!newColName.trim()) return;
    const res = await fetch("/api/research/collections", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: newColName.trim() }),
    });
    const json = (await res.json().catch(() => ({}))) as {
      collection?: ResearchCollection;
      error?: string;
    };
    if (res.ok && json.collection) {
      setCollections((prev) => [...prev, json.collection!]);
      setNewColName("");
    } else {
      setNotice({ variant: "danger", text: json.error ?? "Could not create collection." });
    }
  }

  async function handleCreateIdea(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/research/ideas", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: ideaTitle,
        description: ideaDesc || null,
        topic_tags: parseCommaList(ideaTags),
      }),
    });
    const json = (await res.json().catch(() => ({}))) as {
      idea?: ResearchIdea;
      error?: string;
    };
    if (res.ok && json.idea) {
      setIdeas((prev) => [json.idea!, ...prev]);
      setIdeaTitle(""); setIdeaDesc(""); setIdeaTags("");
      setNotice({ variant: "success", text: "Research idea saved." });
    } else {
      setNotice({ variant: "danger", text: json.error ?? "Could not save idea." });
    }
  }

  const savedKeys = new Set(papers.map((p) => `${p.source_provider}:${p.external_id}`));

  return (
    <div className="space-y-6">
      <header className="border-b border-border-subtle pb-4">
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-gold-hover">
          Scholarly Discovery
        </p>
        <h1 className="mt-1 font-display text-[30px] sm:text-[34px] font-medium text-ink tracking-[-0.025em]">
          Research &amp; Innovation
        </h1>
        <p className="mt-1 text-sm text-ink-muted">
          Search real scholarly publications, organize literature collections, and separate verified metadata from AI-generated explanations.
        </p>
      </header>

      {migrationWarning && (
        <Alert variant="warning" title="Database migration required">
          {migrationWarning}
        </Alert>
      )}
      {notice && <Alert variant={notice.variant}>{notice.text}</Alert>}

      <TabsBar
        active={tab}
        onChange={setTab}
        tabs={[
          { value: "discover", label: "Scholarly Search", icon: <FlaskConical className="h-4 w-4" />, badge: results.length || undefined },
          { value: "library", label: "Reading List & Notes", icon: <BookOpen className="h-4 w-4" />, badge: papers.length },
          { value: "ideas", label: "Research Ideas", icon: <Lightbulb className="h-4 w-4" />, badge: ideas.length },
        ]}
      />

      {tab === "discover" && (
        <div className="space-y-5">
          <Card>
            <CardContent className="p-4">
              <form onSubmit={handleSearch} className="flex flex-col sm:flex-row gap-3 items-end">
                <div className="flex-1 w-full">
                  <Input
                    label="Search real publications (OpenAlex, Crossref, arXiv)"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="e.g. retrieval augmented generation, graph neural networks, solar forecasting"
                    required
                  />
                </div>
                <Button type="submit" loading={searching}>
                  <Search className="h-4 w-4" />
                  Search papers
                </Button>
              </form>
              {providerStatuses.length > 0 && (
                <div className="flex flex-wrap gap-2 mt-3">
                  {providerStatuses.map((ps) => (
                    <Badge key={ps.provider} variant={ps.ok ? "success" : "danger"}>
                      {ps.provider}: {ps.ok ? `${ps.count} found` : ps.error || "unavailable"}
                    </Badge>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {results.length === 0 ? (
            <EmptyState
              icon={<FlaskConical className="h-5 w-5" />}
              title="Search live scholarly databases"
              description="Results come directly from OpenAlex, Crossref, and arXiv—no invented citations, DOIs, or authors."
            />
          ) : (
            <div className="space-y-3">
              {results.map((p) => {
                const isSaved = savedKeys.has(`${p.source_provider}:${p.external_id}`);
                return (
                  <Card key={`${p.source_provider}:${p.external_id}`}>
                    <CardHeader>
                      <div className="space-y-1">
                        <div className="flex flex-wrap gap-1.5">
                          <Badge variant="emerald" className="uppercase text-[10px]">{p.source_provider}</Badge>
                          {p.is_open_access && <Badge variant="success">Open Access</Badge>}
                          {p.citation_count !== null && <Badge variant="neutral">{p.citation_count} citations</Badge>}
                        </div>
                        <CardTitle className="leading-snug pt-1">{p.title}</CardTitle>
                        <CardDescription>
                          {p.authors.slice(0, 5).join(", ") || "Authors not listed"}
                          {p.authors.length > 5 ? " et al." : ""}
                          {p.venue ? ` · ${p.venue}` : ""}
                          {p.published_date ? ` · ${p.published_date}` : ""}
                        </CardDescription>
                      </div>
                      <Button
                        size="sm"
                        variant={isSaved ? "outline" : "primary"}
                        disabled={isSaved}
                        onClick={() => void handleSavePaper(p)}
                      >
                        <Bookmark className="h-3.5 w-3.5" />
                        {isSaved ? "Saved" : "Save paper"}
                      </Button>
                    </CardHeader>
                    <CardContent className="space-y-2.5 text-sm">
                      {p.abstract && (
                        <p className="text-ink-secondary leading-relaxed line-clamp-4">{p.abstract}</p>
                      )}
                      <div className="flex flex-wrap items-center gap-4 text-xs">
                        <a href={p.source_url} target="_blank" rel="noopener noreferrer" className="text-emerald font-semibold inline-flex items-center gap-1 hover:underline">
                          Source <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                        {p.open_access_url && (
                          <a href={p.open_access_url} target="_blank" rel="noopener noreferrer" className="text-emerald inline-flex items-center gap-1 hover:underline">
                            Open-Access PDF <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                        )}
                        {p.doi && <span className="font-mono-code text-ink-muted">DOI: {p.doi}</span>}
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      )}

      {tab === "library" && (
        <div className="space-y-4">
          <form onSubmit={handleCreateCollection} className="flex gap-2 max-w-md items-end">
            <div className="flex-1">
              <Input label="New collection" value={newColName} onChange={(e) => setNewColName(e.target.value)} placeholder="e.g. Final Year Literature Review" />
            </div>
            <Button type="submit" size="sm" variant="outline"><Plus className="h-4 w-4" /> Create</Button>
          </form>

          {papers.length === 0 ? (
            <EmptyState
              icon={<BookOpen className="h-5 w-5" />}
              title="Your reading list is empty"
              description="Save real publications from Scholarly Search to add notes, organize collections, or request grounded AI explanations."
            />
          ) : (
            papers.map((p) => (
              <Card key={p.id}>
                <CardHeader>
                  <div>
                    <div className="flex flex-wrap gap-1.5 mb-1">
                      <Badge variant="emerald" className="uppercase text-[10px]">{p.source_provider}</Badge>
                      <Badge variant="neutral">Saved External Source</Badge>
                      <Badge variant="neutral" className="capitalize">{p.reading_status.replaceAll("_", " ")}</Badge>
                    </div>
                    <CardTitle>{p.title}</CardTitle>
                    <CardDescription>{p.authors.slice(0, 4).join(", ")}{p.published_date ? ` · ${p.published_date}` : ""}</CardDescription>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      loading={summarizingId === p.id}
                      onClick={() => void handleSummarize(p.id)}
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      Explain with AI
                    </Button>
                    <button
                      type="button"
                      className="p-2 text-ink-subtle hover:text-danger cursor-pointer"
                      onClick={async () => {
                        const r = await fetch(`/api/research/papers/${p.id}`, { method: "DELETE" });
                        if (r.ok) setPapers((prev) => prev.filter((x) => x.id !== p.id));
                      }}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </CardHeader>
                <CardContent className="space-y-3 text-sm">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <Select
                      label="Reading status"
                      value={p.reading_status}
                      onChange={(e) =>
                        void handleUpdatePaper(p.id, {
                          reading_status: e.target.value as SavedResearchPaper["reading_status"],
                        })
                      }
                    >
                      <option value="to_read">To read</option>
                      <option value="reading">Reading</option>
                      <option value="completed">Completed</option>
                    </Select>
                    <Select
                      label="Collection"
                      value={p.collection_id ?? ""}
                      onChange={(e) =>
                        void handleUpdatePaper(p.id, { collection_id: e.target.value || null })
                      }
                    >
                      <option value="">Unassigned</option>
                      {collections.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </Select>
                  </div>
                  {p.ai_summary && (
                    <div className="rounded-[var(--radius-md)] border border-emerald-border bg-emerald-soft/40 p-3 text-xs text-ink-secondary whitespace-pre-line">
                      <p className="font-semibold text-emerald mb-1">
                        AI-Generated Explanation ({p.ai_summary_model ?? "Gemini"}) — distinct from publication metadata
                      </p>
                      {p.ai_summary}
                    </div>
                  )}
                  <Textarea
                    label="Literature notes"
                    value={noteDrafts[p.id] ?? p.notes ?? ""}
                    onChange={(e) => setNoteDrafts((prev) => ({ ...prev, [p.id]: e.target.value }))}
                    className="min-h-[72px]"
                  />
                  <div className="flex flex-wrap justify-between items-center gap-2">
                    <div className="flex flex-wrap items-center gap-3">
                      <a href={p.source_url} target="_blank" rel="noopener noreferrer" className="text-xs font-semibold text-emerald hover:underline inline-flex items-center gap-1">
                        Original source <ExternalLink className="h-3 w-3" />
                      </a>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          setCopiedNotice(null);
                          setSharePaper(p);
                        }}
                      >
                        Review &amp; share citation
                      </Button>
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => void handleUpdatePaper(p.id, { notes: noteDrafts[p.id] ?? p.notes ?? "" })}
                    >
                      Save notes
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))
          )}
        </div>
      )}

      {tab === "ideas" && (
        <div className="space-y-4">
          <Card>
            <CardContent className="p-4">
              <form onSubmit={handleCreateIdea} className="space-y-3">
                <Input label="Research idea / problem statement" value={ideaTitle} onChange={(e) => setIdeaTitle(e.target.value)} required />
                <Textarea label="Notes & hypotheses" value={ideaDesc} onChange={(e) => setIdeaDesc(e.target.value)} />
                <Input label="Topics (comma-separated)" value={ideaTags} onChange={(e) => setIdeaTags(e.target.value)} />
                <Button type="submit" size="sm"><Plus className="h-4 w-4" /> Save idea</Button>
              </form>
            </CardContent>
          </Card>
          {ideas.map((idea) => (
            <Card key={idea.id}>
              <CardHeader>
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <Badge variant="neutral">Draft Student Idea</Badge>
                    <Badge variant="neutral" className="capitalize">{idea.status}</Badge>
                  </div>
                  <CardTitle>{idea.title}</CardTitle>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setCopiedNotice(null);
                    setShareIdea(idea);
                  }}
                >
                  Preview &amp; share
                </Button>
              </CardHeader>
              {idea.description && <CardContent className="text-sm text-ink-secondary pt-0">{idea.description}</CardContent>}
            </Card>
          ))}
        </div>
      )}

      {/* Explicit Confirmation Dialog: Share External Paper Citation */}
      <Modal
        open={Boolean(sharePaper)}
        onClose={() => setSharePaper(null)}
        title="Review Citation Before Sharing"
      >
        {sharePaper && (
          <div className="space-y-3 text-sm">
            <Alert variant="info" title="External publication attribution">
              This is a saved external publication from <strong className="uppercase">{sharePaper.source_provider}</strong> — it is NOT labeled as your own authored publication.
            </Alert>
            <div className="rounded-[var(--radius-md)] border border-border bg-canvas-subtle/50 p-3.5 space-y-1.5 text-xs">
              <p className="font-semibold text-ink text-sm">{sharePaper.title}</p>
              <p className="text-ink-secondary">
                <strong>Authors:</strong> {sharePaper.authors.join(", ") || "Not listed"}
              </p>
              <p className="text-ink-secondary">
                <strong>Source:</strong> {sharePaper.venue ?? sharePaper.source_provider}
                {sharePaper.published_date ? ` (${sharePaper.published_date})` : ""}
              </p>
              {sharePaper.doi && (
                <p className="font-mono-code text-ink-secondary">
                  <strong>DOI:</strong> {sharePaper.doi}
                </p>
              )}
              {sharePaper.abstract && (
                <p className="text-ink-muted line-clamp-4 pt-1">{sharePaper.abstract}</p>
              )}
            </div>
            {copiedNotice && <Alert variant="success">{copiedNotice}</Alert>}
            <div className="flex flex-wrap justify-end gap-2 pt-2">
              <Button variant="outline" size="sm" onClick={() => setSharePaper(null)}>
                Cancel
              </Button>
              <Button
                size="sm"
                onClick={async () => {
                  const text = `${sharePaper.authors.join(", ")} — "${sharePaper.title}" (${sharePaper.venue ?? sharePaper.source_provider}${sharePaper.published_date ? `, ${sharePaper.published_date}` : ""})${sharePaper.doi ? ` DOI: ${sharePaper.doi}` : ""} · Source: ${sharePaper.source_url}`;
                  await navigator.clipboard?.writeText(text).catch(() => {});
                  setCopiedNotice("Properly attributed citation copied to clipboard.");
                }}
              >
                Confirm &amp; copy attributed citation
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Explicit Confirmation Dialog: Share Student Research Idea */}
      <Modal
        open={Boolean(shareIdea)}
        onClose={() => setShareIdea(null)}
        title="Review Research Idea Before Sharing"
      >
        {shareIdea && (
          <div className="space-y-3 text-sm">
            <Alert variant="warning" title="Confirm before sharing publicly">
              Only share draft research notes you are ready to disclose. This does not mark the idea as a peer-reviewed publication.
            </Alert>
            <div className="rounded-[var(--radius-md)] border border-border bg-canvas-subtle/50 p-3.5 space-y-1.5 text-xs">
              <p className="font-semibold text-ink text-sm">{shareIdea.title}</p>
              {shareIdea.description && <p className="text-ink-secondary whitespace-pre-line">{shareIdea.description}</p>}
              {shareIdea.topic_tags.length > 0 && (
                <div className="flex flex-wrap gap-1 pt-1">
                  {shareIdea.topic_tags.map((t) => <Badge key={t} variant="neutral">{t}</Badge>)}
                </div>
              )}
            </div>
            {copiedNotice && <Alert variant="success">{copiedNotice}</Alert>}
            <div className="flex flex-wrap justify-end gap-2 pt-2">
              <Button variant="outline" size="sm" onClick={() => setShareIdea(null)}>
                Keep private
              </Button>
              <Button
                size="sm"
                onClick={async () => {
                  const text = `Research Idea (Draft): ${shareIdea.title}\n${shareIdea.description ?? ""}`.trim();
                  await navigator.clipboard?.writeText(text).catch(() => {});
                  setCopiedNotice("Draft research idea summary copied for sharing.");
                }}
              >
                Confirm &amp; copy summary
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
