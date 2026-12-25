"use client";

import * as React from "react";
import { cn } from "@/utils/cn";

export interface TabOption<T extends string = string> {
  value: T;
  label: string;
  icon?: React.ReactNode;
  badge?: string | number;
}

export function TabsBar<T extends string>({
  tabs,
  active,
  onChange,
  className,
}: {
  tabs: TabOption<T>[];
  active: T;
  onChange: (value: T) => void;
  className?: string;
}) {
  return (
    <div
      role="tablist"
      className={cn(
        "flex items-center gap-1.5 overflow-x-auto pb-1 border-b border-border",
        className
      )}
    >
      {tabs.map((tab) => {
        const isSelected = tab.value === active;
        return (
          <button
            key={tab.value}
            type="button"
            role="tab"
            aria-selected={isSelected}
            onClick={() => onChange(tab.value)}
            className={cn(
              "inline-flex shrink-0 items-center gap-2 whitespace-nowrap border-b-2 px-3.5 py-2.5 text-[13.5px] font-medium transition-colors cursor-pointer -mb-px",
              isSelected
                ? "border-emerald text-emerald"
                : "border-transparent text-ink-muted hover:text-ink hover:border-border-strong"
            )}
          >
            {tab.icon}
            <span>{tab.label}</span>
            {tab.badge !== undefined && tab.badge !== "" && (
              <span
                className={cn(
                  "rounded-full px-1.5 py-0.5 text-[11px] font-semibold",
                  isSelected
                    ? "bg-emerald-soft text-emerald"
                    : "bg-canvas-subtle text-ink-muted"
                )}
              >
                {tab.badge}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
