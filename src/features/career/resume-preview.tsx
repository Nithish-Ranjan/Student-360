"use client";

import * as React from "react";
import type { ResumeContent, ResumeTemplate } from "@/types/phase2";
import { cn } from "@/utils/cn";

export function ResumePreview({
  content,
  template,
  className,
}: {
  content: ResumeContent;
  template: ResumeTemplate;
  className?: string;
}) {
  const p = content.personal;
  const contactItems = [
    p.email,
    p.phone,
    p.location,
    p.linkedin_url,
    p.github_url,
    p.portfolio_url,
  ].filter((x) => x && x.trim().length > 0);

  const isEditorial = template === "classic_editorial";
  const isModern = template === "modern_minimal";
  const isCompact = template === "compact_technical";

  const headingClass = cn(
    "text-[11px] font-bold uppercase tracking-[0.14em] mb-2",
    isEditorial && "text-emerald border-b border-emerald/40 pb-1 font-sans",
    isModern && "text-ink border-b-2 border-ink pb-1 font-sans",
    isCompact && "text-emerald-deep border-b border-border-strong pb-0.5 font-sans"
  );

  return (
    <article
      className={cn(
        "print-only-resume bg-white text-[#1a1f1c] border border-border shadow-sm rounded-[var(--radius-md)] mx-auto",
        isCompact ? "p-6 text-[12px] leading-[1.45]" : "p-7 sm:p-9 text-[13px] leading-[1.55]",
        className
      )}
    >
      {/* Header */}
      <header
        className={cn(
          "pb-4 mb-5",
          isEditorial && "border-b-2 border-emerald text-center",
          isModern && "border-b border-border text-left",
          isCompact && "border-b border-border-strong flex flex-wrap justify-between gap-2 pb-3 mb-4"
        )}
      >
        <div>
          <h1
            className={cn(
              "font-semibold tracking-[-0.02em] text-[#111613]",
              isEditorial && "font-display text-[28px]",
              isModern && "font-sans text-[26px]",
              isCompact && "font-sans text-[22px]"
            )}
          >
            {p.full_name || "Your Full Name"}
          </h1>
          {p.headline && (
            <p className="mt-0.5 text-[13px] font-medium text-[#3b5249]">
              {p.headline}
            </p>
          )}
        </div>
        {contactItems.length > 0 && (
          <div
            className={cn(
              "mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11.5px] text-[#4f5953]",
              isEditorial && "justify-center",
              isCompact && "mt-0 justify-end max-w-[300px] text-right"
            )}
          >
            {contactItems.map((item, idx) => (
              <span key={idx} className="break-all">
                {item}
              </span>
            ))}
          </div>
        )}
      </header>

      <div className={cn(isCompact ? "space-y-3.5" : "space-y-5")}>
        {/* Summary */}
        {content.summary.trim() && (
          <section>
            <h2 className={headingClass}>Professional Summary</h2>
            <p className="text-[#2c3430] whitespace-pre-line">{content.summary}</p>
          </section>
        )}

        {/* Education */}
        {content.education.some((e) => e.institution || e.degree || e.field) && (
          <section>
            <h2 className={headingClass}>Education</h2>
            <div className="space-y-2.5">
              {content.education.map((edu) => (
                <div key={edu.id}>
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <p className="font-semibold text-[#111613]">
                      {edu.institution || "Institution"}
                    </p>
                    <p className="text-[11.5px] text-[#5c6660]">
                      {[edu.start_date, edu.end_date].filter(Boolean).join(" – ")}
                    </p>
                  </div>
                  <p className="text-[#2c3430]">
                    {[edu.degree, edu.field].filter(Boolean).join(" in ")}
                    {edu.gpa ? ` · GPA: ${edu.gpa}` : ""}
                  </p>
                  {edu.highlights && (
                    <p className="text-[12px] text-[#4a544e] mt-0.5 whitespace-pre-line">
                      {edu.highlights}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Skills */}
        {(content.technical_skills.length > 0 || content.soft_skills.length > 0) && (
          <section>
            <h2 className={headingClass}>Skills</h2>
            <div className="space-y-1.5 text-[#2c3430]">
              {content.technical_skills.length > 0 && (
                <p>
                  <strong className="font-semibold text-[#111613]">Technical:</strong>{" "}
                  {content.technical_skills.join(", ")}
                </p>
              )}
              {content.soft_skills.length > 0 && (
                <p>
                  <strong className="font-semibold text-[#111613]">Soft Skills:</strong>{" "}
                  {content.soft_skills.join(", ")}
                </p>
              )}
            </div>
          </section>
        )}

        {/* Work Experience */}
        {content.work_experience.some((e) => e.organization || e.role) && (
          <section>
            <h2 className={headingClass}>Work Experience</h2>
            <div className="space-y-3">
              {content.work_experience.map((ex) => (
                <div key={ex.id}>
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <p className="font-semibold text-[#111613]">
                      {ex.role || "Role"}
                      {ex.organization ? ` · ${ex.organization}` : ""}
                    </p>
                    <p className="text-[11.5px] text-[#5c6660]">
                      {[ex.start_date, ex.current ? "Present" : ex.end_date]
                        .filter(Boolean)
                        .join(" – ")}
                    </p>
                  </div>
                  {ex.location && (
                    <p className="text-[11.5px] text-[#5c6660]">{ex.location}</p>
                  )}
                  {ex.description && (
                    <p className="mt-1 text-[#2c3430] whitespace-pre-line">
                      {ex.description}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Internships */}
        {content.internships.some((e) => e.organization || e.role) && (
          <section>
            <h2 className={headingClass}>Internships</h2>
            <div className="space-y-3">
              {content.internships.map((ex) => (
                <div key={ex.id}>
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <p className="font-semibold text-[#111613]">
                      {ex.role || "Intern"}
                      {ex.organization ? ` · ${ex.organization}` : ""}
                    </p>
                    <p className="text-[11.5px] text-[#5c6660]">
                      {[ex.start_date, ex.current ? "Present" : ex.end_date]
                        .filter(Boolean)
                        .join(" – ")}
                    </p>
                  </div>
                  {ex.location && (
                    <p className="text-[11.5px] text-[#5c6660]">{ex.location}</p>
                  )}
                  {ex.description && (
                    <p className="mt-1 text-[#2c3430] whitespace-pre-line">
                      {ex.description}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Projects */}
        {content.projects.some((pr) => pr.name || pr.description) && (
          <section>
            <h2 className={headingClass}>Projects</h2>
            <div className="space-y-3">
              {content.projects.map((pr) => (
                <div key={pr.id}>
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <p className="font-semibold text-[#111613]">
                      {pr.name || "Project"}
                      {pr.role ? ` — ${pr.role}` : ""}
                    </p>
                    <p className="text-[11.5px] text-[#5c6660]">
                      {[pr.start_date, pr.end_date].filter(Boolean).join(" – ")}
                    </p>
                  </div>
                  {(pr.tech_stack || pr.url) && (
                    <p className="text-[11.5px] text-[#3b5249]">
                      {[pr.tech_stack, pr.url].filter(Boolean).join(" · ")}
                    </p>
                  )}
                  {pr.description && (
                    <p className="mt-1 text-[#2c3430] whitespace-pre-line">
                      {pr.description}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Certifications */}
        {content.certifications.some((c) => c.name || c.issuer) && (
          <section>
            <h2 className={headingClass}>Certifications</h2>
            <ul className="space-y-1 text-[#2c3430]">
              {content.certifications.map((cert) => (
                <li key={cert.id} className="flex flex-wrap justify-between gap-2">
                  <span>
                    <strong className="font-medium text-[#111613]">{cert.name}</strong>
                    {cert.issuer ? ` — ${cert.issuer}` : ""}
                  </span>
                  {cert.date && (
                    <span className="text-[11.5px] text-[#5c6660]">{cert.date}</span>
                  )}
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* Achievements */}
        {content.achievements.length > 0 && (
          <section>
            <h2 className={headingClass}>Achievements</h2>
            <ul className="list-disc pl-5 space-y-1 text-[#2c3430]">
              {content.achievements.map((item, i) => (
                <li key={i}>{item}</li>
              ))}
            </ul>
          </section>
        )}

        {/* Extracurriculars */}
        {content.extracurriculars.length > 0 && (
          <section>
            <h2 className={headingClass}>Extracurricular Activities</h2>
            <ul className="list-disc pl-5 space-y-1 text-[#2c3430]">
              {content.extracurriculars.map((item, i) => (
                <li key={i}>{item}</li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </article>
  );
}
