import type { Metadata } from "next";
import Link from "next/link";
import { ExternalLink, Github, GraduationCap, Mail, Phone } from "lucide-react";
import { createClient, isServerSupabaseConfigured } from "@/lib/supabase/server";
import type { PublicPortfolioPayload } from "@/types/phase2";
import { Badge, Card, CardContent } from "@/components/ui/card";
import { BrandLogo } from "@/components/ui/brand-logo";

export const metadata: Metadata = {
  title: "Student Portfolio",
};

export default async function PublicPortfolioPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;

  if (!isServerSupabaseConfigured()) {
    return (
      <div className="min-h-screen bg-canvas flex items-center justify-center p-6">
        <Card className="max-w-md text-center">
          <CardContent className="p-8 space-y-3">
            <h1 className="font-display text-2xl text-ink">Portfolio Unavailable</h1>
            <p className="text-sm text-ink-muted">Supabase Cloud is not configured in this environment.</p>
          </CardContent>
        </Card>
      </div>
    );
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_public_portfolio", {
    p_slug: slug,
  });

  if (error || !data) {
    return (
      <div className="min-h-screen bg-canvas flex flex-col items-center justify-center p-6 gap-6">
        <BrandLogo />
        <Card className="max-w-md text-center">
          <CardContent className="p-8 space-y-3">
            <h1 className="font-display text-2xl text-ink">Portfolio Not Found</h1>
            <p className="text-sm text-ink-muted">
              This portfolio either does not exist or is currently set to private by the student.
            </p>
            <Link href="/login" className="inline-block pt-2 text-sm font-medium text-emerald hover:underline">
              Open STUDENT 360
            </Link>
          </CardContent>
        </Card>
      </div>
    );
  }

  const pf = data as PublicPortfolioPayload;
  const bgClass =
    pf.theme === "sage_minimal"
      ? "bg-sage-soft"
      : pf.theme === "classic_academic"
      ? "bg-surface"
      : "bg-canvas";

  return (
    <div className={`min-h-screen ${bgClass} text-ink`}>
      <div className="mx-auto max-w-4xl px-5 py-12 sm:py-16 space-y-10">
        {/* Hero */}
        <header className="space-y-4 border-b border-border pb-8">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <BrandLogo />
            <Badge variant="emerald">Public Student Portfolio</Badge>
          </div>
          <div className="pt-4 space-y-2">
            <h1 className="font-display text-4xl sm:text-5xl font-medium tracking-[-0.025em] text-ink">
              {pf.full_name}
            </h1>
            {pf.headline && (
              <p className="text-lg text-emerald font-medium">{pf.headline}</p>
            )}
            {pf.bio && (
              <p className="max-w-2xl text-[15.5px] text-ink-secondary leading-relaxed pt-1">
                {pf.bio}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-4 pt-2 text-sm text-ink-muted">
            {pf.email && (
              <a href={`mailto:${pf.email}`} className="inline-flex items-center gap-1.5 hover:text-emerald">
                <Mail className="h-4 w-4" /> {pf.email}
              </a>
            )}
            {pf.phone && (
              <span className="inline-flex items-center gap-1.5">
                <Phone className="h-4 w-4" /> {pf.phone}
              </span>
            )}
            {pf.social_links?.github && (
              <a href={pf.social_links.github} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 hover:text-emerald">
                <Github className="h-4 w-4" /> GitHub
              </a>
            )}
            {pf.social_links?.linkedin && (
              <a href={pf.social_links.linkedin} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 hover:text-emerald">
                <ExternalLink className="h-4 w-4" /> LinkedIn
              </a>
            )}
            {pf.social_links?.website && (
              <a href={pf.social_links.website} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 hover:text-emerald">
                <ExternalLink className="h-4 w-4" /> Website
              </a>
            )}
          </div>
        </header>

        {/* Education */}
        {(pf.college_name || pf.course_name) && (
          <section className="space-y-3">
            <h2 className="font-display text-2xl font-medium text-ink flex items-center gap-2">
              <GraduationCap className="h-5 w-5 text-emerald" />
              Education
            </h2>
            <Card>
              <CardContent className="p-5 space-y-1">
                {pf.college_name && <p className="font-semibold text-ink">{pf.college_name}</p>}
                {pf.course_name && (
                  <p className="text-sm text-ink-secondary">
                    {pf.course_name}
                    {pf.degree_type ? ` · ${pf.degree_type}` : ""}
                    {pf.department ? ` · ${pf.department}` : ""}
                  </p>
                )}
                {(pf.current_academic_year || pf.expected_graduation_year) && (
                  <p className="text-xs text-ink-muted">
                    {pf.current_academic_year && pf.course_duration_years
                      ? `Year ${pf.current_academic_year} of ${pf.course_duration_years}`
                      : ""}
                    {pf.expected_graduation_year
                      ? ` · Expected graduation ${pf.expected_graduation_year}`
                      : ""}
                  </p>
                )}
              </CardContent>
            </Card>
          </section>
        )}

        {/* Skills & Interests */}
        {(pf.skills.length > 0 || pf.interests.length > 0) && (
          <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {pf.skills.length > 0 && (
              <div className="space-y-3">
                <h2 className="font-display text-2xl font-medium text-ink">Skills</h2>
                <div className="flex flex-wrap gap-2">
                  {pf.skills.map((s) => (
                    <Badge key={s} variant="emerald">{s}</Badge>
                  ))}
                </div>
              </div>
            )}
            {pf.interests.length > 0 && (
              <div className="space-y-3">
                <h2 className="font-display text-2xl font-medium text-ink">Interests</h2>
                <div className="flex flex-wrap gap-2">
                  {pf.interests.map((i) => (
                    <Badge key={i} variant="gold">{i}</Badge>
                  ))}
                </div>
              </div>
            )}
          </section>
        )}

        {/* Career goals */}
        {pf.career_goals && (
          <section className="space-y-2">
            <h2 className="font-display text-2xl font-medium text-ink">Focus &amp; Goals</h2>
            <p className="text-sm text-ink-secondary leading-relaxed">{pf.career_goals}</p>
          </section>
        )}

        {/* Projects */}
        {pf.projects.length > 0 && (
          <section className="space-y-4">
            <h2 className="font-display text-2xl font-medium text-ink">Selected Projects</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {pf.projects.map((p) => (
                <Card key={p.id}>
                  <CardContent className="p-5 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-display text-lg font-medium text-ink">{p.title}</h3>
                      {p.is_featured && <Badge variant="gold">Featured</Badge>}
                    </div>
                    <p className="text-xs text-ink-muted">{p.category}</p>
                    {(p.short_summary || p.description || p.ai_summary) && (
                      <p className="text-sm text-ink-secondary leading-relaxed">
                        {p.short_summary || p.ai_summary || p.description}
                      </p>
                    )}
                    {p.tech_stack.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {p.tech_stack.map((t) => (
                          <span key={t} className="rounded-full bg-canvas-subtle border border-border-subtle px-2 py-0.5 text-[11px] text-ink-secondary">
                            {t}
                          </span>
                        ))}
                      </div>
                    )}
                    <div className="flex flex-wrap gap-3 pt-2 text-xs">
                      {p.repo_url && (
                        <a href={p.repo_url} target="_blank" rel="noopener noreferrer" className="text-emerald font-medium hover:underline inline-flex items-center gap-1">
                          <Github className="h-3.5 w-3.5" /> Source
                        </a>
                      )}
                      {p.live_url && (
                        <a href={p.live_url} target="_blank" rel="noopener noreferrer" className="text-emerald font-medium hover:underline inline-flex items-center gap-1">
                          <ExternalLink className="h-3.5 w-3.5" /> Live
                        </a>
                      )}
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          </section>
        )}

        {/* Achievements */}
        {pf.achievements.length > 0 && (
          <section className="space-y-3">
            <h2 className="font-display text-2xl font-medium text-ink">Achievements</h2>
            <ul className="list-disc pl-5 space-y-1.5 text-sm text-ink-secondary">
              {pf.achievements.map((a, idx) => <li key={idx}>{a}</li>)}
            </ul>
          </section>
        )}

        <footer className="border-t border-border pt-6 text-xs text-ink-subtle flex flex-wrap justify-between gap-2">
          <span>Published via STUDENT 360 · Only student-approved fields are displayed.</span>
          <Link href="/login" className="hover:text-emerald">STUDENT 360</Link>
        </footer>
      </div>
    </div>
  );
}
