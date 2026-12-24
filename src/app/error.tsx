"use client";

import { useEffect } from "react";
import { AlertTriangle, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[STUDENT 360 Error Boundary]", error.message);
  }, [error]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-canvas px-4">
      <div className="max-w-md w-full rounded-[var(--radius-xl)] bg-surface border border-border p-8 text-center shadow-sm">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-danger-soft text-danger border border-danger-border">
          <AlertTriangle className="h-5 w-5" />
        </div>
        <h1 className="font-display text-2xl font-medium text-ink">
          Something went wrong
        </h1>
        <p className="mt-2 text-sm text-ink-muted leading-relaxed">
          An unexpected issue interrupted this view. You can try again without losing your saved progress.
        </p>
        <div className="mt-6 flex justify-center">
          <Button onClick={reset} variant="primary">
            <RefreshCw className="h-4 w-4" />
            Try again
          </Button>
        </div>
      </div>
    </div>
  );
}
