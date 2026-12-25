import * as React from "react";
import { cn } from "@/utils/cn";

export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn("skeleton rounded-[var(--radius-md)]", className)}
    />
  );
}

/**
 * Refined branded loading screen using the Pale Sage & Ivory identity.
 * Used for initial application transitions without artificial delays.
 */
export function BrandSplashLoader({
  label = "Preparing your workspace",
}: {
  label?: string;
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={label}
      className="min-h-screen w-full bg-ivory flex flex-col items-center justify-center px-6"
    >
      <div className="flex flex-col items-center gap-6 page-enter">
        {/* Animated orbital STUDENT 360 brand mark */}
        <div className="relative flex h-20 w-20 items-center justify-center">
          <svg
            viewBox="0 0 80 80"
            className="jarvis-ring-orbit absolute inset-0 h-full w-full"
            aria-hidden="true"
          >
            <circle
              cx="40"
              cy="40"
              r="36"
              stroke="#DDE3D8"
              strokeWidth="2"
              fill="none"
            />
            <path
              d="M 40 4 A 36 36 0 0 1 76 40"
              stroke="#496653"
              strokeWidth="2.5"
              strokeLinecap="round"
              fill="none"
            />
            <path
              d="M 40 76 A 36 36 0 0 1 12 60"
              stroke="#C6A66A"
              strokeWidth="2"
              strokeLinecap="round"
              fill="none"
            />
          </svg>
          <div className="relative flex h-12 w-12 items-center justify-center rounded-[14px] bg-emerald text-white shadow-sm">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <circle cx="12" cy="12" r="8.25" stroke="currentColor" strokeWidth="1.6" />
              <path
                d="M12 3.75A8.25 8.25 0 0 1 20.25 12"
                stroke="#c6a66a"
                strokeWidth="2.1"
                strokeLinecap="round"
              />
              <circle cx="12" cy="12" r="3" fill="currentColor" />
            </svg>
          </div>
        </div>

        <div className="text-center space-y-1">
          <p className="font-display text-2xl font-semibold tracking-[-0.02em] text-ink">
            STUDENT <span className="text-emerald">360</span>
          </p>
          <p className="text-xs font-medium uppercase tracking-[0.16em] text-ink-muted">
            {label}
          </p>
        </div>

        {/* Subtle progress bar sweep */}
        <div className="w-48 h-1 rounded-full bg-pale-sage overflow-hidden border border-border">
          <div className="loader-sweep h-full w-1/2 rounded-full bg-emerald" />
        </div>
      </div>
    </div>
  );
}

/**
 * Shell-aligned page skeleton wrapper so loading never shifts layout.
 */
function ModuleSkeletonShell({ children }: { children: React.ReactNode }) {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Loading page content"
      className="min-h-screen bg-ivory flex"
    >
      <aside className="hidden lg:flex lg:w-[272px] lg:shrink-0 lg:flex-col bg-surface border-r border-border p-5 space-y-6">
        <div className="flex items-center gap-2.5 pb-4 border-b border-border-subtle">
          <Skeleton className="h-9 w-9 rounded-[11px]" />
          <div className="space-y-1.5 flex-1">
            <Skeleton className="h-4 w-28" />
            <Skeleton className="h-2.5 w-20" />
          </div>
        </div>
        <div className="space-y-2">
          {Array.from({ length: 8 }).map((_, i) => (
            <Skeleton key={i} className="h-10 w-full" />
          ))}
        </div>
      </aside>
      <div className="flex-1 pt-20 lg:pt-8 px-4 sm:px-6 lg:px-10 xl:px-12 pb-16 max-w-[1280px] w-full mx-auto space-y-6 page-enter">
        {children}
      </div>
    </div>
  );
}

export function DashboardSkeleton() {
  return (
    <ModuleSkeletonShell>
      <div className="flex flex-wrap items-end justify-between gap-4 pb-3 border-b border-border-subtle">
        <div className="space-y-2">
          <Skeleton className="h-3 w-36" />
          <Skeleton className="h-9 w-64" />
          <Skeleton className="h-4 w-80 max-w-full" />
        </div>
        <Skeleton className="h-9 w-28" />
      </div>
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-7 space-y-5">
          <div className="rounded-[var(--radius-lg)] bg-surface border border-border p-6 space-y-4">
            <div className="flex justify-between">
              <Skeleton className="h-5 w-36" />
              <Skeleton className="h-5 w-24 rounded-full" />
            </div>
            <Skeleton className="h-2.5 w-full rounded-full" />
            <Skeleton className="h-3.5 w-48" />
          </div>
          <div className="rounded-[var(--radius-lg)] bg-surface border border-border p-6 space-y-4">
            <Skeleton className="h-5 w-44" />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-20 w-full" />
              ))}
            </div>
          </div>
        </div>
        <div className="xl:col-span-5 space-y-5">
          <Skeleton className="h-48 w-full rounded-[var(--radius-lg)]" />
          <Skeleton className="h-40 w-full rounded-[var(--radius-lg)]" />
          <Skeleton className="h-44 w-full rounded-[var(--radius-lg)]" />
        </div>
      </div>
    </ModuleSkeletonShell>
  );
}

export function ResumeSkeleton() {
  return (
    <ModuleSkeletonShell>
      <div className="space-y-2 pb-4 border-b border-border-subtle">
        <Skeleton className="h-3 w-32" />
        <Skeleton className="h-9 w-56" />
        <Skeleton className="h-4 w-96 max-w-full" />
      </div>
      <div className="flex gap-3 border-b border-border pb-2">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-8 w-28" />
        ))}
      </div>
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-6 space-y-4">
          <Skeleton className="h-52 w-full rounded-[var(--radius-lg)]" />
          <Skeleton className="h-36 w-full rounded-[var(--radius-lg)]" />
          <Skeleton className="h-48 w-full rounded-[var(--radius-lg)]" />
        </div>
        <div className="xl:col-span-6">
          <div className="rounded-[var(--radius-lg)] bg-surface border border-border p-8 space-y-5">
            <Skeleton className="h-7 w-48 mx-auto" />
            <Skeleton className="h-3 w-64 mx-auto" />
            <div className="space-y-2 pt-3 border-t border-border-subtle">
              <Skeleton className="h-3 w-28" />
              <Skeleton className="h-3 w-full" />
              <Skeleton className="h-3 w-5/6" />
            </div>
            <div className="space-y-2 pt-3">
              <Skeleton className="h-3 w-24" />
              <Skeleton className="h-14 w-full" />
              <Skeleton className="h-14 w-full" />
            </div>
          </div>
        </div>
      </div>
    </ModuleSkeletonShell>
  );
}

export function LearningSkeleton() {
  return (
    <ModuleSkeletonShell>
      <div className="space-y-2 pb-4 border-b border-border-subtle">
        <Skeleton className="h-3 w-36" />
        <Skeleton className="h-9 w-48" />
        <Skeleton className="h-4 w-80 max-w-full" />
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-28 w-full rounded-[var(--radius-lg)]" />
        ))}
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-40 w-full rounded-[var(--radius-lg)]" />
        ))}
      </div>
    </ModuleSkeletonShell>
  );
}

export function ProjectsSkeleton() {
  return (
    <ModuleSkeletonShell>
      <div className="space-y-2 pb-4 border-b border-border-subtle">
        <Skeleton className="h-3 w-40" />
        <Skeleton className="h-9 w-60" />
        <Skeleton className="h-4 w-80 max-w-full" />
      </div>
      <div className="flex gap-3 border-b border-border pb-2">
        <Skeleton className="h-8 w-28" />
        <Skeleton className="h-8 w-36" />
        <Skeleton className="h-8 w-32" />
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-52 w-full rounded-[var(--radius-lg)]" />
        ))}
      </div>
    </ModuleSkeletonShell>
  );
}

export function ProductivitySkeleton() {
  return (
    <ModuleSkeletonShell>
      <div className="space-y-2 pb-4 border-b border-border-subtle">
        <Skeleton className="h-3 w-36" />
        <Skeleton className="h-9 w-48" />
      </div>
      <Skeleton className="h-20 w-full rounded-[var(--radius-lg)]" />
      <div className="space-y-3">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-24 w-full rounded-[var(--radius-lg)]" />
        ))}
      </div>
    </ModuleSkeletonShell>
  );
}

export function ProfileSettingsSkeleton() {
  return (
    <ModuleSkeletonShell>
      <div className="space-y-2 pb-4 border-b border-border-subtle max-w-4xl">
        <Skeleton className="h-3 w-32" />
        <Skeleton className="h-9 w-44" />
      </div>
      <div className="space-y-5 max-w-4xl">
        <Skeleton className="h-44 w-full rounded-[var(--radius-lg)]" />
        <Skeleton className="h-56 w-full rounded-[var(--radius-lg)]" />
        <Skeleton className="h-40 w-full rounded-[var(--radius-lg)]" />
      </div>
    </ModuleSkeletonShell>
  );
}
