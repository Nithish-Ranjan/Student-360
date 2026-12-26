"use client";

import * as React from "react";
import { NumberOdometer } from "@/components/ui/motion";

export interface DashboardRealStat {
  label: string;
  value: number;
  suffix?: string;
  hint: string;
}

/**
 * Displays strictly REAL database-backed metrics using a calm 60 FPS Number Odometer.
 * Never animates fabricated values.
 */
export function DashboardStatsStrip({ stats }: { stats: DashboardRealStat[] }) {
  return (
    <section
      aria-label="Workspace metrics"
      className="stagger-group grid grid-cols-2 lg:grid-cols-4 gap-3.5"
    >
      {stats.map((st) => (
        <div
          key={st.label}
          className="rounded-[var(--radius-lg)] bg-surface border border-border px-5 py-4 shadow-xs"
        >
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-subtle">
            {st.label}
          </p>
          <p className="mt-1.5 font-display text-[28px] sm:text-[32px] font-medium leading-none text-ink tracking-[-0.02em]">
            <NumberOdometer value={st.value} suffix={st.suffix ?? ""} />
          </p>
          <p className="mt-1.5 text-xs text-ink-muted leading-snug">{st.hint}</p>
        </div>
      ))}
    </section>
  );
}
