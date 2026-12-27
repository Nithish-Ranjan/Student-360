import type { Metadata } from "next";
import Link from "next/link";
import {
  Award,
  Briefcase,
  ExternalLink,
  Github,
  GraduationCap,
  Linkedin,
  Mail,
  Phone,
  Sparkles,
} from "lucide-react";
import { createClient, isServerSupabaseConfigured } from "@/lib/supabase/server";
import type { PortfolioSectionKey, PublicPortfolioPayload } from "@/types/phase2";
import { Badge } from "@/components/ui/card";
import { BrandLogo } from "@/components/ui/brand-logo";

export const metadata: Metadata = {
  title: "Portfolio",
};

const DEFAULT_SECTION_ORDER: PortfolioSectionKey[] = [
  "about",
  "education",
  "skills",
  "experience",
  "internships",
  "projects",
  "certifications",
  "achievements",
];

export default async function PublicPortfolioPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;

  if (!isServerSupabaseConfigured()) {
    return (
      <div className="min-h-[100svh] bg-ivory flex items-center justify-center p-6">
        <div className="max-w-md rounded-[var(--radius-xl)] bg-surface border border-border p-8 text-center shadow-sm space-y-2">
          <h1 className="font-display text-2xl text-ink">Portfolio Unavailable</h1>
          <p className="text-sm text-ink-muted">Supabase Cloud is not configured in this environment.</p>
        </div>
      </div>
    );
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_public_portfolio", {
    p_slug: slug,
  });

  if (error || !data) {
    return (
      <div className="min-h-[100svh] bg-ivory flex flex-col items-center justify-center p-6 gap-6">
        <BrandLogo />
        <div className="max-w-md rounded-[var(--radius-xl)] bg-surface border border-border p-8 text-center shadow-sm space-y-3">
          <h1 className="font-display text-2xl text-ink">Portfolio Not Found</h1>
          <p className="text-sm text-ink-muted leading-relaxed">
            This portfolio either does not exist or is currently set to private by the student.
          </p>
          <Link
            href="/login"
            className="inline-block pt-2 text-sm font-semibold text-emerald hover:underline"
          >
            Open STUDENT 360
          </Link>
        </div>
      </div>
    );
  }

  const pf = data as PublicPortfolioPayload;
  const order: PortfolioSectionKey[] =
    Array.isArray(pf.section_order) && pf.section_order.length > 0
      ? pf.section_order
      : DEFAULT_SECTION_ORDER;

  const surfaceBg =
    pf.theme === "sage_minimal"
      ? "bg-pale-sage"
      : pf.theme === "classic_academic"
      ? "bg-surface"
      : "bg-ivory";

  const educationItems = pf.education ?? [];
  const expItems = pf.work_experience ?? [];
  const internItems = pf.internships ?? [];
  const certItems = pf.certifications ?? [];
  const softSkills = pf.soft_skills ?? [];
  const extracurriculars = pf.extracurriculars ?? [];
  const resumeProjects = pf.resume_projects ?? [];
  // Merge profile skills & synced resume technical_skills (case-insensitive dedup; RPC gates both by show_skills)
  const mergedTechnicalSkills = Array.from(
    new Map(
      [...(pf.skills ?? []), ...(pf.technical_skills ?? [])]
        .filter((s) => typeof s === "string" && s.trim().length > 0)
        .map((s) => [s.trim().toLowerCase(), s.trim()])
    ).values()
  );

  const renderSection = (key: PortfolioSectionKey) => {
    switch (key) {
      case "about":
        if (!pf.bio && !pf.career_goals) return null;
        return (
          <section key="about" className="grid grid-cols-1 md:grid-cols-12 gap-6 py-10 border-t border-border">
            <div className="md:col-span-4">
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-gold-hover">
                01 · About
              </p>
              <h2 className="mt-1.5 font-display text-2xl font-medium text-ink">
                Background &amp; Direction
              </h2>
            </div>
            <div className="md:col-span-8 space-y-4">
              {pf.bio && (
                <p className="text-[16px] text-ink-secondary leading-[1.75] whitespace-pre-line">
                  {pf.bio}
                </p>
              )}
              {pf.career_goals && pf.career_goals !== pf.bio && (
                <div className="rounded-[var(--radius-lg)] bg-surface border border-border p-5">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-emerald mb-1.5">
                    Current Focus
                  </p>
                  <p className="text-sm text-ink-secondary leading-relaxed">{pf.career_goals}</p>
                </div>
              )}
            </div>
          </section>
        );

      case "education":
        if (!pf.college_name && !pf.course_name && educationItems.length === 0) return null;
        return (
          <section key="education" className="grid grid-cols-1 md:grid-cols-12 gap-6 py-10 border-t border-border">
            <div className="md:col-span-4">
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-gold-hover">
                Education
              </p>
              <h2 className="mt-1.5 font-display text-2xl font-medium text-ink flex items-center gap-2">
                <GraduationCap className="h-5 w-5 text-emerald" />
                Academic Path
              </h2>
            </div>
            <div className="md:col-span-8 space-y-4">
              {educationItems.length > 0 ? (
                educationItems.map((edu) => (
                  <div
                    key={edu.id}
                    className="rounded-[var(--radius-lg)] bg-surface border border-border p-5 space-y-1.5"
                  >
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <p className="font-display text-lg font-medium text-ink">
                        {edu.institution || "Institution"}
                      </p>
                      <span className="text-xs font-medium text-ink-muted">
                        {[edu.start_date, edu.end_date].filter(Boolean).join(" – ")}
                      </span>
                    </div>
                    <p className="text-sm text-emerald font-medium">
                      {[edu.degree, edu.field].filter(Boolean).join(" · ")}
                      {edu.gpa ? ` · GPA ${edu.gpa}` : ""}
                    </p>
                    {edu.highlights && (
                      <p className="text-sm text-ink-secondary leading-relaxed pt-1">
                        {edu.highlights}
                      </p>
                    )}
                  </div>
                ))
              ) : (
                <div className="rounded-[var(--radius-lg)] bg-surface border border-border p-5 space-y-1">
                  {pf.college_name && (
                    <p className="font-display text-lg font-medium text-ink">{pf.college_name}</p>
                  )}
                  {pf.course_name && (
                    <p className="text-sm text-emerald font-medium">
                      {pf.course_name}
                      {pf.degree_type ? ` · ${pf.degree_type}` : ""}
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
                </div>
              )}
            </div>
          </section>
        );

      case "skills":
        if (mergedTechnicalSkills.length === 0 && softSkills.length === 0 && pf.interests.length === 0) return null;
        return (
          <section key="skills" className="grid grid-cols-1 md:grid-cols-12 gap-6 py-10 border-t border-border">
            <div className="md:col-span-4">
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-gold-hover">
                Capabilities
              </p>
              <h2 className="mt-1.5 font-display text-2xl font-medium text-ink">
                Skills &amp; Interests
              </h2>
            </div>
            <div className="md:col-span-8 space-y-5">
              {mergedTechnicalSkills.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-semibold uppercase tracking-[0.12em] text-ink-muted">
                    Technical Skills
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {mergedTechnicalSkills.map((s) => (
                      <Badge key={s} variant="emerald" className="px-3 py-1 text-[12.5px]">
                        {s}
                      </Badge>
                    ))}
                  </div>
                </div>
              )}
              {softSkills.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-semibold uppercase tracking-[0.12em] text-ink-muted">
                    Strengths
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {softSkills.map((s) => (
                      <Badge key={s} variant="neutral" className="px-3 py-1 text-[12.5px]">
                        {s}
                      </Badge>
                    ))}
                  </div>
                </div>
              )}
              {pf.interests.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-semibold uppercase tracking-[0.12em] text-ink-muted">
                    Areas of Interest
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {pf.interests.map((i) => (
                      <Badge key={i} variant="gold" className="px-3 py-1 text-[12.5px]">
                        {i}
                      </Badge>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </section>
        );

      case "experience":
        if (expItems.length === 0) return null;
        return (
          <section key="experience" className="grid grid-cols-1 md:grid-cols-12 gap-6 py-10 border-t border-border">
            <div className="md:col-span-4">
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-gold-hover">
                Experience
              </p>
              <h2 className="mt-1.5 font-display text-2xl font-medium text-ink flex items-center gap-2">
                <Briefcase className="h-5 w-5 text-emerald" />
                Work History
              </h2>
            </div>
            <div className="md:col-span-8 space-y-5 border-l border-soft-sage pl-6">
              {expItems.map((ex) => (
                <div key={ex.id} className="relative space-y-1">
                  <span
                    aria-hidden="true"
                    className="absolute -left-[29px] top-2 h-2.5 w-2.5 rounded-full bg-emerald ring-4 ring-ivory"
                  />
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <p className="font-display text-lg font-medium text-ink">{ex.role}</p>
                    <span className="text-xs text-ink-muted">
                      {[ex.start_date, ex.current ? "Present" : ex.end_date].filter(Boolean).join(" – ")}
                    </span>
                  </div>
                  <p className="text-sm font-medium text-emerald">
                    {ex.organization}
                    {ex.location ? ` · ${ex.location}` : ""}
                  </p>
                  {ex.description && (
                    <p className="text-sm text-ink-secondary leading-relaxed whitespace-pre-line pt-1">
                      {ex.description}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </section>
        );

      case "internships":
        if (internItems.length === 0) return null;
        return (
          <section key="internships" className="grid grid-cols-1 md:grid-cols-12 gap-6 py-10 border-t border-border">
            <div className="md:col-span-4">
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-gold-hover">
                Internships
              </p>
              <h2 className="mt-1.5 font-display text-2xl font-medium text-ink">
                Applied Training
              </h2>
            </div>
            <div className="md:col-span-8 space-y-4">
              {internItems.map((ex) => (
                <div key={ex.id} className="rounded-[var(--radius-lg)] bg-surface border border-border p-5 space-y-1">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <p className="font-display text-lg font-medium text-ink">{ex.role}</p>
                    <span className="text-xs text-ink-muted">
                      {[ex.start_date, ex.current ? "Present" : ex.end_date].filter(Boolean).join(" – ")}
                    </span>
                  </div>
                  <p className="text-sm font-medium text-emerald">{ex.organization}</p>
                  {ex.description && (
                    <p className="text-sm text-ink-secondary leading-relaxed whitespace-pre-line pt-1">
                      {ex.description}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </section>
        );

      case "projects": {
        const hasProjects = pf.projects.length > 0 || resumeProjects.length > 0;
        if (!hasProjects) return null;
        return (
          <section key="projects" className="py-10 border-t border-border space-y-6">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-gold-hover">
                  Showcase
                </p>
                <h2 className="mt-1.5 font-display text-3xl font-medium text-ink">
                  Selected Projects
                </h2>
              </div>
              <span className="text-xs text-ink-muted">
                {pf.projects.length + resumeProjects.length} documented builds
              </span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {pf.projects.map((p) => (
                <article
                  key={p.id}
                  className="card-interactive rounded-[var(--radius-xl)] bg-surface border border-border p-6 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <Badge variant="neutral">{p.category}</Badge>
                      {p.is_featured && <Badge variant="gold"><Sparkles className="h-3 w-3" /> Featured</Badge>}
                    </div>
                    <h3 className="font-display text-xl font-medium text-ink">{p.title}</h3>
                    <p className="text-sm text-ink-secondary leading-relaxed">
                      {p.short_summary || p.ai_summary || p.description}
                    </p>
                    {p.tech_stack.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {p.tech_stack.map((t) => (
                          <span
                            key={t}
                            className="rounded-full bg-pale-sage border border-border px-2.5 py-0.5 text-[11px] text-ink-secondary font-medium"
                          >
                            {t}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                  {(p.repo_url || p.live_url) && (
                    <div className="flex flex-wrap gap-4 pt-3 border-t border-border-subtle text-xs font-semibold">
                      {p.repo_url && (
                        <a href={p.repo_url} target="_blank" rel="noopener noreferrer" className="text-emerald hover:underline inline-flex items-center gap-1">
                          <Github className="h-3.5 w-3.5" /> Source
                        </a>
                      )}
                      {p.live_url && (
                        <a href={p.live_url} target="_blank" rel="noopener noreferrer" className="text-emerald hover:underline inline-flex items-center gap-1">
                          <ExternalLink className="h-3.5 w-3.5" /> Live demo
                        </a>
                      )}
                    </div>
                  )}
                </article>
              ))}
              {resumeProjects.map((rp) => (
                <article
                  key={`res-${rp.id}`}
                  className="card-interactive rounded-[var(--radius-xl)] bg-surface border border-border p-6 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-2">
                    <Badge variant="emerald">Resume Project</Badge>
                    <h3 className="font-display text-xl font-medium text-ink">{rp.name}</h3>
                    {rp.role && <p className="text-xs font-medium text-emerald">{rp.role}</p>}
                    {rp.description && (
                      <p className="text-sm text-ink-secondary leading-relaxed">{rp.description}</p>
                    )}
                    {rp.tech_stack && (
                      <p className="text-xs text-ink-muted font-medium pt-1">{rp.tech_stack}</p>
                    )}
                  </div>
                  {rp.url && /^https?:\/\//i.test(rp.url) && (
                    <a
                      href={rp.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs font-semibold text-emerald hover:underline inline-flex items-center gap-1 pt-3 border-t border-border-subtle"
                    >
                      <ExternalLink className="h-3.5 w-3.5" /> View project
                    </a>
                  )}
                </article>
              ))}
            </div>
          </section>
        );
      }

      case "certifications":
        if (certItems.length === 0) return null;
        return (
          <section key="certifications" className="grid grid-cols-1 md:grid-cols-12 gap-6 py-10 border-t border-border">
            <div className="md:col-span-4">
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-gold-hover">
                Credentials
              </p>
              <h2 className="mt-1.5 font-display text-2xl font-medium text-ink flex items-center gap-2">
                <Award className="h-5 w-5 text-emerald" />
                Certifications
              </h2>
            </div>
            <div className="md:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {certItems.map((c) => (
                <div key={c.id} className="rounded-[var(--radius-lg)] bg-surface border border-border p-4 space-y-1">
                  <p className="text-sm font-semibold text-ink">{c.name}</p>
                  <p className="text-xs text-ink-muted">
                    {[c.issuer, c.date].filter(Boolean).join(" · ")}
                  </p>
                </div>
              ))}
            </div>
          </section>
        );

      case "achievements":
        if (pf.achievements.length === 0 && extracurriculars.length === 0) return null;
        return (
          <section key="achievements" className="grid grid-cols-1 md:grid-cols-12 gap-6 py-10 border-t border-border">
            <div className="md:col-span-4">
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-gold-hover">
                Highlights
              </p>
              <h2 className="mt-1.5 font-display text-2xl font-medium text-ink">
                Achievements &amp; Activities
              </h2>
            </div>
            <div className="md:col-span-8 space-y-4">
              {pf.achievements.length > 0 && (
                <ul className="space-y-2.5">
                  {pf.achievements.map((a, i) => (
                    <li
                      key={i}
                      className="rounded-[var(--radius-md)] bg-surface border border-border px-4 py-3 text-sm text-ink-secondary flex items-start gap-3"
                    >
                      <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-gold shrink-0" />
                      <span>{a}</span>
                    </li>
                  ))}
                </ul>
              )}
              {extracurriculars.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-semibold uppercase tracking-[0.12em] text-ink-muted">
                    Activities &amp; Additional Sections
                  </p>
                  <ul className="space-y-2">
                    {extracurriculars.map((item, i) => (
                      <li
                        key={i}
                        className="rounded-[var(--radius-md)] bg-surface border border-border-subtle px-4 py-2.5 text-sm text-ink-secondary"
                      >
                        {item}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </section>
        );

      default:
        return null;
    }
  };

  return (
    <div className={`min-h-[100svh] ${surfaceBg} text-ink overflow-x-clip`}>
      <div className="mx-auto max-w-5xl px-5 sm:px-8 py-10 sm:py-16 page-enter">
        {/* Top bar */}
        <div className="flex flex-wrap items-center justify-between gap-4 pb-10">
          <BrandLogo />
          <Badge variant="emerald">Verified Student Portfolio</Badge>
        </div>

        {/* Editorial Hero */}
        <header className="pb-12 space-y-6">
          <div className="inline-flex items-center gap-2.5">
            <span className="h-px w-8 bg-gold" />
            <span className="text-[11px] font-semibold uppercase tracking-[0.2em] text-gold-hover">
              {pf.college_name || "STUDENT 360 Showcase"}
            </span>
          </div>
          <h1 className="font-display text-4xl sm:text-5xl md:text-6xl font-medium tracking-[-0.03em] leading-[1.06] text-ink max-w-4xl break-words">
            {pf.full_name}
          </h1>
          {pf.headline && (
            <p className="text-xl sm:text-2xl text-emerald font-normal max-w-3xl leading-snug">
              {pf.headline}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-3 pt-2">
            {pf.email && (
              <a
                href={`mailto:${pf.email}`}
                className="inline-flex items-center gap-2 rounded-full bg-emerald text-white px-5 py-2.5 text-sm font-medium hover:bg-emerald-hover transition-colors shadow-xs"
              >
                <Mail className="h-4 w-4" /> Get in touch
              </a>
            )}
            {pf.social_links?.github && (
              <a
                href={pf.social_links.github}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-full border border-border-strong bg-surface px-4 py-2 text-sm font-medium text-ink hover:border-emerald transition-colors"
              >
                <Github className="h-4 w-4 text-emerald" /> GitHub
              </a>
            )}
            {pf.social_links?.linkedin && (
              <a
                href={pf.social_links.linkedin}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-full border border-border-strong bg-surface px-4 py-2 text-sm font-medium text-ink hover:border-emerald transition-colors"
              >
                <Linkedin className="h-4 w-4 text-emerald" /> LinkedIn
              </a>
            )}
            {pf.social_links?.website && (
              <a
                href={pf.social_links.website}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-full border border-border-strong bg-surface px-4 py-2 text-sm font-medium text-ink hover:border-emerald transition-colors"
              >
                <ExternalLink className="h-4 w-4 text-emerald" /> Website
              </a>
            )}
            {pf.phone && (
              <span className="inline-flex items-center gap-1.5 px-3 py-2 text-sm text-ink-muted">
                <Phone className="h-4 w-4" /> {pf.phone}
              </span>
            )}
          </div>
        </header>

        {/* Ordered, privacy-controlled sections */}
        {order.map((key) => renderSection(key))}

        <footer className="mt-12 border-t border-border pt-6 flex flex-wrap justify-between gap-2 text-xs text-ink-subtle">
          <span>
            Curated with STUDENT 360 · Only explicitly approved student records are displayed.
          </span>
          <Link href="/login" className="font-medium hover:text-emerald transition-colors">
            STUDENT 360
          </Link>
        </footer>
      </div>
    </div>
  );
}
