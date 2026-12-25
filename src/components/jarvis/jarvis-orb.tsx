"use client";

import * as React from "react";
import { Check, Loader2, Mic, MicOff, Volume2, X } from "lucide-react";
import { useJarvis } from "@/components/jarvis/jarvis-provider";
import { cn } from "@/utils/cn";
import type { JarvisState } from "@/types/jarvis";

const STATE_LABELS: Record<JarvisState, string> = {
  INITIALIZING: "Initializing",
  PERMISSION_REQUIRED: "Mic access",
  STANDBY: "Standby",
  WAKE_WORD_DETECTED: "Ready",
  COMMAND_LISTENING: "Listening",
  PROCESSING: "Thinking",
  COLLECTING_INFORMATION: "Follow-up",
  WAITING_FOR_CONFIRMATION: "Confirm",
  EXECUTING_ACTION: "Executing",
  VERIFYING_ACTION: "Verifying",
  SPEAKING: "Speaking",
  RECOVERING: "Recovering",
  ERROR: "Attention",
  DISABLED: "Paused",
};

/**
 * Minimal, persistent JARVIS ambient indicator.
 * Strictly NOT a chatbot: no text input, no history, no drawer, no send button.
 */
export function JarvisOrb() {
  const {
    state,
    mode,
    statusNote,
    isMicActive,
    pendingAction,
    activate,
    confirmPending,
    cancelPending,
  } = useJarvis();

  const isBusy =
    state === "PROCESSING" ||
    state === "EXECUTING_ACTION" ||
    state === "VERIFYING_ACTION" ||
    state === "INITIALIZING" ||
    state === "RECOVERING";

  return (
    <div
      className="no-print fixed bottom-5 right-5 z-40 flex flex-col items-end gap-2.5 pointer-events-none"
      aria-live="polite"
    >
      {/* Confirmation prompt only when a mutating action awaits explicit approval */}
      {state === "WAITING_FOR_CONFIRMATION" && pendingAction && (
        <div className="pointer-events-auto max-w-[290px] rounded-[var(--radius-lg)] bg-surface-elevated border border-gold-border px-4 py-3 shadow-md">
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-gold-hover">
            JARVIS Confirmation
          </p>
          <p className="mt-1 text-[13px] text-ink leading-snug">
            {pendingAction.summary}
          </p>
          <div className="mt-3 flex items-center gap-2">
            <button
              type="button"
              onClick={() => void confirmPending()}
              className="inline-flex h-8 items-center gap-1.5 rounded-[var(--radius-sm)] bg-emerald px-3 text-xs font-medium text-surface-elevated hover:bg-emerald-hover transition-colors cursor-pointer"
            >
              <Check className="h-3.5 w-3.5" />
              Confirm
            </button>
            <button
              type="button"
              onClick={cancelPending}
              className="inline-flex h-8 items-center gap-1.5 rounded-[var(--radius-sm)] border border-border bg-canvas-subtle px-3 text-xs font-medium text-ink-secondary hover:text-ink transition-colors cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Compact persistent voice indicator pill */}
      <button
        type="button"
        onClick={() => void activate()}
        aria-label={`JARVIS voice assistant — ${STATE_LABELS[state]}. ${statusNote}`}
        title={
          mode === "auth_onboarding"
            ? "JARVIS (Limited onboarding voice guidance — never speak passwords)"
            : "JARVIS Voice Assistant — Tap to speak"
        }
        className={cn(
          "pointer-events-auto group flex items-center gap-2.5 rounded-full border pl-2 pr-3.5 py-2 shadow-md transition-all duration-200 cursor-pointer",
          isMicActive
            ? "bg-emerald text-surface-elevated border-emerald-deep"
            : state === "SPEAKING"
            ? "bg-surface-elevated text-ink border-emerald-border"
            : state === "WAITING_FOR_CONFIRMATION"
            ? "bg-gold-soft text-ink border-gold-border"
            : state === "ERROR" || state === "PERMISSION_REQUIRED"
            ? "bg-surface-elevated text-ink border-warning-border"
            : "bg-surface-elevated/95 text-ink border-border-strong hover:border-emerald/50 backdrop-blur-sm"
        )}
      >
        <span className="relative flex h-8 w-8 items-center justify-center rounded-full">
          {isMicActive && (
            <span
              aria-hidden="true"
              className="jarvis-ring-pulse absolute inset-0 rounded-full bg-gold/45"
            />
          )}
          {state === "SPEAKING" && (
            <span
              aria-hidden="true"
              className="jarvis-ring-pulse absolute inset-0 rounded-full bg-emerald/25"
            />
          )}
          <span
            className={cn(
              "relative flex h-8 w-8 items-center justify-center rounded-full transition-colors",
              isMicActive
                ? "bg-surface-elevated/20 text-surface-elevated"
                : state === "DISABLED"
                ? "bg-canvas-subtle text-ink-subtle"
                : state === "SPEAKING"
                ? "bg-emerald-soft text-emerald"
                : "bg-emerald text-surface-elevated"
            )}
          >
            {isBusy ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : state === "SPEAKING" ? (
              <Volume2 className="h-4 w-4" />
            ) : state === "DISABLED" ? (
              <MicOff className="h-4 w-4" />
            ) : (
              <Mic className="h-4 w-4" />
            )}
          </span>
        </span>
        <span className="flex flex-col items-start text-left leading-tight">
          <span
            className={cn(
              "text-[11px] font-semibold tracking-[0.12em] uppercase",
              isMicActive ? "text-surface-elevated" : "text-ink"
            )}
          >
            JARVIS
          </span>
          <span
            className={cn(
              "text-[11px]",
              isMicActive ? "text-surface-elevated/85" : "text-ink-muted"
            )}
          >
            {STATE_LABELS[state]}
          </span>
        </span>
      </button>
    </div>
  );
}
