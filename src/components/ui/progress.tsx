import * as React from "react";
import { cn } from "@/utils/cn";

export function ProgressBar({
  value,
  tone = "emerald",
  className,
  height = "sm",
}: {
  value: number;
  tone?: "emerald" | "gold" | "sage" | "danger";
  className?: string;
  height?: "xs" | "sm" | "md";
}) {
  const clamped = Math.max(0, Math.min(100, Math.round(value)));
  const colors = {
    emerald: "bg-emerald",
    gold: "bg-gold",
    sage: "bg-sage",
    danger: "bg-danger",
  };
  const heights = {
    xs: "h-1.5",
    sm: "h-2.5",
    md: "h-3.5",
  };
  return (
    <div
      role="progressbar"
      aria-valuenow={clamped}
      aria-valuemin={0}
      aria-valuemax={100}
      className={cn(
        "w-full overflow-hidden rounded-full bg-canvas-subtle border border-border-subtle",
        heights[height],
        className
      )}
    >
      <div
        className={cn(
          "h-full rounded-full transition-all duration-300",
          colors[tone]
        )}
        style={{ width: `${clamped}%` }}
      />
    </div>
  );
}
