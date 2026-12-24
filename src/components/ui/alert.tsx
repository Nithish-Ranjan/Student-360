import * as React from "react";
import { AlertCircle, CheckCircle2, Info, AlertTriangle } from "lucide-react";
import { cn } from "@/utils/cn";

export type AlertVariant = "info" | "success" | "warning" | "danger";

const alertStyles: Record<AlertVariant, { box: string; icon: React.ReactNode }> = {
  info: {
    box: "bg-info-soft border-info-border text-info",
    icon: <Info className="h-4 w-4 shrink-0 mt-0.5" />,
  },
  success: {
    box: "bg-success-soft border-success-border text-success",
    icon: <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />,
  },
  warning: {
    box: "bg-warning-soft border-warning-border text-warning",
    icon: <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />,
  },
  danger: {
    box: "bg-danger-soft border-danger-border text-danger",
    icon: <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />,
  },
};

export function Alert({
  variant = "info",
  title,
  children,
  className,
}: {
  variant?: AlertVariant;
  title?: string;
  children: React.ReactNode;
  className?: string;
}) {
  const cfg = alertStyles[variant];
  return (
    <div
      role={variant === "danger" ? "alert" : "status"}
      className={cn(
        "flex items-start gap-3 rounded-[var(--radius-md)] border px-4 py-3 text-[13.5px] leading-relaxed",
        cfg.box,
        className
      )}
    >
      {cfg.icon}
      <div className="space-y-0.5 min-w-0">
        {title && <p className="font-semibold text-ink">{title}</p>}
        <div className="text-ink-secondary">{children}</div>
      </div>
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center text-center rounded-[var(--radius-lg)] border border-dashed border-border-strong bg-canvas-subtle/60 px-6 py-10",
        className
      )}
    >
      <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-surface-elevated border border-border text-emerald">
        {icon}
      </div>
      <h4 className="font-display text-lg font-medium text-ink">{title}</h4>
      <p className="mt-1.5 max-w-md text-sm text-ink-muted leading-relaxed">
        {description}
      </p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
