import * as React from "react";
import { cn } from "@/utils/cn";

export function BrandLogo({
  compact = false,
  className,
}: {
  compact?: boolean;
  className?: string;
}) {
  return (
    <div className={cn("inline-flex items-center gap-2.5 select-none", className)}>
      <div className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-[11px] bg-emerald text-surface-elevated shadow-xs border border-emerald-deep/20">
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
          className="text-surface-elevated"
        >
          <circle cx="12" cy="12" r="8.25" stroke="currentColor" strokeWidth="1.6" strokeOpacity="0.9" />
          <path
            d="M12 3.75A8.25 8.25 0 0 1 20.25 12"
            stroke="#d4b475"
            strokeWidth="2.1"
            strokeLinecap="round"
          />
          <circle cx="12" cy="12" r="3" fill="currentColor" />
        </svg>
      </div>
      {!compact && (
        <div className="flex flex-col leading-none">
          <span className="font-display text-[17px] font-semibold tracking-[-0.02em] text-ink">
            STUDENT <span className="text-emerald">360</span>
          </span>
          <span className="mt-0.5 text-[10px] font-medium uppercase tracking-[0.14em] text-gold-hover">
            Personal Ecosystem
          </span>
        </div>
      )}
    </div>
  );
}
