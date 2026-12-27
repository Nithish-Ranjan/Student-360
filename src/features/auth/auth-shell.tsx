import * as React from "react";
import { BrandLogo } from "@/components/ui/brand-logo";

export function AuthShell({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  return (
    <div className="min-h-[100svh] w-full grid grid-cols-1 lg:grid-cols-12 bg-canvas overflow-x-clip">
      {/* Left panel: clean, distraction-free authentication form */}
      <main className="lg:col-span-6 xl:col-span-5 flex flex-col justify-between px-4 py-6 sm:px-10 sm:py-8 md:px-14 lg:px-12 xl:px-16">
        <header className="flex items-center justify-between">
          <BrandLogo />
          <span className="hidden sm:inline-flex items-center rounded-full border border-border bg-canvas-subtle px-3 py-1 text-[11px] font-medium text-ink-muted tracking-[0.04em]">
            Student Ecosystem
          </span>
        </header>

        <div className="my-10 w-full max-w-[420px] mx-auto">
          <div className="mb-7">
            <h1 className="font-display text-[32px] sm:text-[36px] font-medium text-ink tracking-[-0.025em] leading-[1.12]">
              {title}
            </h1>
            <p className="mt-2.5 text-[14.5px] text-ink-muted leading-relaxed">
              {subtitle}
            </p>
          </div>
          {children}
          {footer && <div className="mt-6 text-center text-sm text-ink-muted">{footer}</div>}
        </div>

        <footer className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-subtle pt-4 border-t border-border-subtle">
          <span>© {new Date().getFullYear()} STUDENT 360</span>
          <span>Encrypted via Supabase Auth · JARVIS voice guidance ready</span>
        </footer>
      </main>

      {/* Right panel: bespoke editorial visual (desktop only) */}
      <aside
        aria-hidden="true"
        className="hidden lg:flex lg:col-span-6 xl:col-span-7 relative overflow-hidden bg-emerald-deep text-surface-elevated p-12 xl:p-16 flex-col justify-between"
      >
        {/* Subtle atmospheric architectural geometry */}
        <svg
          viewBox="0 0 800 800"
          className="pointer-events-none absolute inset-0 h-full w-full opacity-[0.18]"
          preserveAspectRatio="xMidYMid slice"
        >
          <circle cx="620" cy="180" r="240" stroke="#c6a66a" strokeWidth="1" fill="none" />
          <circle cx="620" cy="180" r="175" stroke="#d8ddcf" strokeWidth="0.75" fill="none" />
          <circle cx="620" cy="180" r="110" stroke="#c6a66a" strokeWidth="0.75" fill="none" />
          <circle cx="140" cy="680" r="300" stroke="#d8ddcf" strokeWidth="0.8" fill="none" />
          <circle cx="140" cy="680" r="210" stroke="#78917d" strokeWidth="0.6" fill="none" />
          <path
            d="M 80 560 Q 340 310 720 140"
            stroke="#c6a66a"
            strokeWidth="1.2"
            strokeDasharray="4 6"
            fill="none"
          />
        </svg>

        <div className="relative z-10 flex items-center gap-3">
          <span className="h-px w-10 bg-gold-border/70" />
          <span className="text-[11px] font-semibold uppercase tracking-[0.2em] text-gold-border">
            Intelligent Student Development
          </span>
        </div>

        {/* Central refined orbital sculpture */}
        <div className="relative z-10 my-auto py-8 max-w-xl">
          <div className="mb-10 flex items-center gap-6">
            <div className="relative h-24 w-24 shrink-0">
              <svg viewBox="0 0 120 120" className="h-full w-full">
                <circle cx="60" cy="60" r="52" stroke="#d8ddcf" strokeOpacity="0.35" strokeWidth="1" fill="none" />
                <circle cx="60" cy="60" r="38" stroke="#c6a66a" strokeOpacity="0.72" strokeWidth="1.2" fill="none" />
                <path
                  d="M 60 8 A 52 52 0 0 1 112 60"
                  stroke="#c6a66a"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  fill="none"
                />
                <circle cx="60" cy="60" r="14" fill="#496653" stroke="#c6a66a" strokeWidth="1.5" />
                <circle cx="60" cy="60" r="4" fill="#f7f5ed" />
                <circle cx="112" cy="60" r="4.5" fill="#c6a66a" />
              </svg>
            </div>
            <div className="space-y-1.5">
              <p className="text-xs uppercase tracking-[0.16em] text-emerald-border">
                360-Degree Perspective
              </p>
              <p className="font-display text-2xl font-normal text-surface-elevated leading-snug">
                One calm workspace for your entire academic journey.
              </p>
            </div>
          </div>

          <p className="font-display text-[34px] xl:text-[42px] font-normal leading-[1.15] tracking-[-0.02em] text-surface-elevated">
            Build clarity across learning, research, and opportunity.
          </p>
          <p className="mt-5 text-[15px] text-emerald-border/90 leading-relaxed max-w-lg">
            Unify your academic profile, skills, and future goals with a quiet,
            private workspace guided by JARVIS — built exclusively for your
            growth from semester one to graduation.
          </p>
        </div>

        <div className="relative z-10 grid grid-cols-3 gap-6 border-t border-surface-elevated/15 pt-7">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-gold-border">
              Private
            </p>
            <p className="mt-1 text-sm text-emerald-border/90">
              Row-level security on every student record.
            </p>
          </div>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-gold-border">
              Academic-First
            </p>
            <p className="mt-1 text-sm text-emerald-border/90">
              Structured around your real degree and timeline.
            </p>
          </div>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-gold-border">
              Voice-Native
            </p>
            <p className="mt-1 text-sm text-emerald-border/90">
              JARVIS executes verified actions on demand.
            </p>
          </div>
        </div>
      </aside>
    </div>
  );
}
