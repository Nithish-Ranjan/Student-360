"use client";

import * as React from "react";
import { Check, Loader2, Mic, MicOff, Pause, X } from "lucide-react";
import { useJarvis } from "@/components/jarvis/jarvis-provider";
import { cn } from "@/utils/cn";
import type { JarvisState } from "@/types/jarvis";

const STATE_LABELS: Record<JarvisState, string> = {
  INITIALIZING: "Initializing",
  PERMISSION_REQUIRED: "Enable mic",
  STANDBY: 'Say "Hey JARVIS"',
  WAKE_WORD_DETECTED: "Wake detected",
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
 * Refined Pale Sage & Forest Sage JARVIS voice orb.
 * Strictly NOT a chatbot: zero text input, zero history, zero chat drawer.
 */
export function JarvisOrb() {
  const {
    state,
    mode,
    statusNote,
    isMicActive,
    isWakeEngineActive,
    pendingAction,
    activate,
    confirmPending,
    cancelPending,
    disable,
  } = useJarvis();

  const isBusy =
    state === "PROCESSING" ||
    state === "EXECUTING_ACTION" ||
    state === "VERIFYING_ACTION" ||
    state === "INITIALIZING" ||
    state === "RECOVERING";

  const isListeningWake = state === "STANDBY" && isWakeEngineActive;
  const displayLabel =
    state === "STANDBY" && !isWakeEngineActive
      ? "Tap to speak"
      : STATE_LABELS[state];

  return (
    <div
      className="no-print fixed bottom-[max(1rem,env(safe-area-inset-bottom))] right-4 sm:bottom-5 sm:right-5 z-40 flex flex-col items-end gap-2.5 pointer-events-none"
      aria-live="polite"
    >
      {/* Confirmation prompt only when a mutating action awaits explicit approval */}
      {state === "WAITING_FOR_CONFIRMATION" && pendingAction && (
        <div className="modal-enter pointer-events-auto max-w-[calc(100vw-2rem)] sm:max-w-[300px] rounded-[var(--radius-lg)] bg-surface border border-gold-border px-4 py-3.5 shadow-md">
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
              className="inline-flex h-8 items-center gap-1.5 rounded-[var(--radius-sm)] bg-emerald px-3 text-xs font-medium text-white hover:bg-emerald-hover transition-colors cursor-pointer"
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

      <div className="pointer-events-auto flex items-center gap-1.5">
        {/* Small pause toggle shown only when automatic wake standby is actively listening */}
        {isListeningWake && (
          <button
            type="button"
            onClick={disable}
            aria-label="Pause JARVIS wake-word listening"
            title="Pause wake-word listening"
            className="flex h-9 w-9 items-center justify-center rounded-full border border-border bg-surface text-ink-muted hover:text-ink hover:bg-canvas-subtle shadow-sm transition-all cursor-pointer active:scale-95"
          >
            <Pause className="h-3.5 w-3.5" />
          </button>
        )}

        {/* Primary compact voice indicator orb */}
        <button
          type="button"
          onClick={() => void activate()}
          aria-label={`JARVIS voice assistant — ${displayLabel}. ${statusNote}`}
          title={
            mode === "auth_onboarding"
              ? "JARVIS (Limited onboarding voice guidance — never speak passwords)"
              : isWakeEngineActive
              ? 'JARVIS wake listening active — say "Hey JARVIS" or tap to speak'
              : "JARVIS Voice Assistant — Tap to speak"
          }
          className={cn(
            "group flex items-center gap-2.5 rounded-full border pl-2 pr-4 py-2 shadow-md transition-all duration-200 cursor-pointer active:scale-[0.98]",
            isMicActive
              ? "bg-emerald text-white border-emerald-deep"
              : state === "WAKE_WORD_DETECTED"
              ? "bg-emerald text-white border-gold"
              : state === "SPEAKING"
              ? "bg-surface text-ink border-sage"
              : state === "WAITING_FOR_CONFIRMATION"
              ? "bg-gold-soft text-ink border-gold-border"
              : state === "ERROR" || state === "PERMISSION_REQUIRED"
              ? "bg-surface text-ink border-warning-border"
              : isListeningWake
              ? "bg-surface text-ink border-emerald-border hover:border-emerald"
              : "bg-surface text-ink border-border hover:border-sage hover:bg-canvas-subtle/60"
          )}
        >
          <span className="relative flex h-8 w-8 items-center justify-center rounded-full">
            {isListeningWake && (
              <span
                aria-hidden="true"
                className="jarvis-ring-pulse absolute inset-0 rounded-full bg-sage/30"
              />
            )}
            {state === "WAKE_WORD_DETECTED" && (
              <span
                aria-hidden="true"
                className="jarvis-ring-wake absolute inset-0 rounded-full bg-gold/55"
              />
            )}
            {isMicActive && (
              <span
                aria-hidden="true"
                className="jarvis-ring-pulse absolute inset-0 rounded-full bg-gold/45"
              />
            )}
            {isBusy && (
              <span
                aria-hidden="true"
                className="jarvis-ring-orbit absolute -inset-0.5 rounded-full border-2 border-transparent border-t-gold border-r-emerald"
              />
            )}
            <span
              className={cn(
                "relative flex h-8 w-8 items-center justify-center rounded-full transition-colors",
                isMicActive || state === "WAKE_WORD_DETECTED"
                  ? "bg-white/20 text-white"
                  : state === "DISABLED"
                  ? "bg-pale-sage text-ink-subtle"
                  : state === "SPEAKING"
                  ? "bg-pale-sage text-emerald"
                  : "bg-emerald text-white"
              )}
            >
              {isBusy ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : state === "SPEAKING" ? (
                <span className="flex items-end gap-[2px] h-3.5" aria-hidden="true">
                  <span className="jarvis-eq-bar w-[2.5px] h-2 rounded-full bg-emerald" style={{ animationDelay: "0ms" }} />
                  <span className="jarvis-eq-bar w-[2.5px] h-3.5 rounded-full bg-emerald" style={{ animationDelay: "150ms" }} />
                  <span className="jarvis-eq-bar w-[2.5px] h-2.5 rounded-full bg-emerald" style={{ animationDelay: "300ms" }} />
                </span>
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
                isMicActive || state === "WAKE_WORD_DETECTED" ? "text-white" : "text-ink"
              )}
            >
              JARVIS
            </span>
            <span
              className={cn(
                "text-[11px]",
                isMicActive || state === "WAKE_WORD_DETECTED" ? "text-pale-sage" : "text-ink-muted"
              )}
            >
              {displayLabel}
            </span>
          </span>
        </button>
      </div>
    </div>
  );
}
