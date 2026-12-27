"use client";

import * as React from "react";
import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from "lucide-react";
import { cn } from "@/utils/cn";

export type ToastVariant = "success" | "error" | "warning" | "info";

export interface ToastMessage {
  id: string;
  variant: ToastVariant;
  title: string;
  description?: string;
}

interface ToastContextValue {
  push: (msg: Omit<ToastMessage, "id"> & { durationMs?: number }) => void;
  dismiss: (id: string) => void;
}

const ToastContext = React.createContext<ToastContextValue | null>(null);

export function useToast(): ToastContextValue {
  const ctx = React.useContext(ToastContext);
  if (!ctx) {
    throw new Error("useToast must be used inside ToastProvider.");
  }
  return ctx;
}

const VARIANT_STYLES: Record<ToastVariant, { box: string; icon: React.ReactNode }> = {
  success: {
    box: "border-success-border bg-surface text-ink",
    icon: <CheckCircle2 className="h-4.5 w-4.5 shrink-0 text-success mt-0.5" />,
  },
  error: {
    box: "border-danger-border bg-surface text-ink",
    icon: <AlertCircle className="h-4.5 w-4.5 shrink-0 text-danger mt-0.5" />,
  },
  warning: {
    box: "border-warning-border bg-surface text-ink",
    icon: <AlertTriangle className="h-4.5 w-4.5 shrink-0 text-warning mt-0.5" />,
  },
  info: {
    box: "border-info-border bg-surface text-ink",
    icon: <Info className="h-4.5 w-4.5 shrink-0 text-info mt-0.5" />,
  },
};

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = React.useState<ToastMessage[]>([]);

  const dismiss = React.useCallback((id: string) => {
    setItems((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const push = React.useCallback(
    (msg: Omit<ToastMessage, "id"> & { durationMs?: number }) => {
      const id =
        typeof crypto !== "undefined" && "randomUUID" in crypto
          ? crypto.randomUUID()
          : `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setItems((prev) => [...prev.slice(-3), { id, variant: msg.variant, title: msg.title, description: msg.description }]);

      // Keep error & warning messages visible until manually dismissed (accessibility!)
      const defaultDuration =
        msg.variant === "error" || msg.variant === "warning" ? 0 : 4500;
      const ms = msg.durationMs !== undefined ? msg.durationMs : defaultDuration;
      if (ms > 0) {
        window.setTimeout(() => dismiss(id), ms);
      }
    },
    [dismiss]
  );

  return (
    <ToastContext.Provider value={{ push, dismiss }}>
      {children}
      <div
        aria-label="Notifications"
        className="no-print fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom))] sm:bottom-24 left-4 right-4 sm:left-auto sm:right-5 z-[60] flex flex-col gap-2.5 sm:w-[360px] pointer-events-none"
      >
        {items.map((item) => {
          const style = VARIANT_STYLES[item.variant];
          return (
            <div
              key={item.id}
              role={item.variant === "error" ? "alert" : "status"}
              aria-live={item.variant === "error" ? "assertive" : "polite"}
              className={cn(
                "toast-enter pointer-events-auto flex items-start gap-3 rounded-[var(--radius-md)] border px-4 py-3 shadow-md",
                style.box
              )}
            >
              {style.icon}
              <div className="min-w-0 flex-1 space-y-0.5">
                <p className="text-[13.5px] font-semibold text-ink leading-snug">
                  {item.title}
                </p>
                {item.description && (
                  <p className="text-[12.5px] text-ink-muted leading-relaxed">
                    {item.description}
                  </p>
                )}
              </div>
              <button
                type="button"
                aria-label="Dismiss notification"
                onClick={() => dismiss(item.id)}
                className="shrink-0 rounded-[var(--radius-sm)] p-1 text-ink-subtle hover:bg-canvas-subtle hover:text-ink transition-colors cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}
