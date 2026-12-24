import * as React from "react";
import { cn } from "@/utils/cn";

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "outline" | "ghost" | "danger" | "gold";
  size?: "sm" | "md" | "lg";
  loading?: boolean;
}

const variantClasses: Record<NonNullable<ButtonProps["variant"]>, string> = {
  primary:
    "bg-emerald text-surface-elevated hover:bg-emerald-hover border border-emerald shadow-xs",
  secondary:
    "bg-canvas-subtle text-ink hover:bg-surface-inset border border-border",
  outline:
    "bg-transparent text-ink hover:bg-surface-elevated border border-border-strong",
  ghost:
    "bg-transparent text-ink-secondary hover:bg-canvas-subtle hover:text-ink border border-transparent",
  danger:
    "bg-danger text-surface-elevated hover:opacity-90 border border-danger shadow-xs",
  gold:
    "bg-gold text-surface-elevated hover:bg-gold-hover border border-gold shadow-xs",
};

const sizeClasses: Record<NonNullable<ButtonProps["size"]>, string> = {
  sm: "h-9 px-3.5 text-sm rounded-[var(--radius-sm)] gap-1.5",
  md: "h-10.5 px-4.5 text-sm rounded-[var(--radius-md)] gap-2",
  lg: "h-12 px-6 text-[15px] rounded-[var(--radius-md)] gap-2.5",
};

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      className,
      variant = "primary",
      size = "md",
      loading = false,
      disabled,
      children,
      type = "button",
      ...props
    },
    ref
  ) => {
    return (
      <button
        ref={ref}
        type={type}
        disabled={disabled || loading}
        className={cn(
          "inline-flex items-center justify-center font-medium transition-all duration-150 cursor-pointer disabled:opacity-55 disabled:cursor-not-allowed whitespace-nowrap select-none",
          variantClasses[variant],
          sizeClasses[size],
          className
        )}
        {...props}
      >
        {loading && (
          <span
            aria-hidden="true"
            className="h-4 w-4 rounded-full border-2 border-current border-t-transparent animate-spin"
          />
        )}
        {children}
      </button>
    );
  }
);
Button.displayName = "Button";
