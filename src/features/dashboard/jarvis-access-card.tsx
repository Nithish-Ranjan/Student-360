"use client";

import * as React from "react";
import { Mic, MicOff, ShieldCheck, Volume2 } from "lucide-react";
import { useJarvis } from "@/components/jarvis/jarvis-provider";
import { Card, CardContent, CardHeader, CardTitle, CardDescription, Badge } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

export function JarvisAccessCard() {
  const {
    state,
    isMicActive,
    isWakeEngineActive,
    supportsSpeechRecognition,
    statusNote,
    activate,
  } = useJarvis();

  return (
    <Card className="bg-emerald-deep text-surface-elevated border-emerald-deep overflow-hidden relative">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-12 -top-12 h-44 w-44 rounded-full border border-gold-border/25"
      />
      <CardHeader className="relative z-10 pb-2">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Badge className="bg-surface-elevated/12 border-gold-border/40 text-gold-border">
              Voice Assistant
            </Badge>
          </div>
          <CardTitle className="text-surface-elevated text-[21px] pt-1">
            JARVIS
          </CardTitle>
          <CardDescription className="text-emerald-border/85">
            Speak naturally to navigate, inspect your profile, update fields, or
            save a task. No chatbox — just verified voice actions.
          </CardDescription>
        </div>
      </CardHeader>
      <CardContent className="relative z-10 space-y-4 pt-2">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-md)] border border-surface-elevated/15 bg-surface-elevated/8 px-3.5 py-2.5 text-xs">
          <span className="inline-flex items-center gap-2 text-emerald-border">
            {state === "SPEAKING" ? (
              <Volume2 className="h-3.5 w-3.5 text-gold-border" />
            ) : isMicActive ? (
              <Mic className="h-3.5 w-3.5 text-gold-border" />
            ) : (
              <MicOff className="h-3.5 w-3.5 text-emerald-border/70" />
            )}
            <span className="truncate">{statusNote}</span>
          </span>
          <span className="font-mono text-[10.5px] uppercase tracking-[0.08em] text-gold-border">
            {state.replaceAll("_", " ")}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            variant="gold"
            size="sm"
            onClick={() => void activate()}
          >
            <Mic className="h-4 w-4" />
            {isMicActive
              ? "Stop listening"
              : supportsSpeechRecognition
              ? "Speak to JARVIS"
              : "Voice unavailable"}
          </Button>
          <span className="inline-flex items-center gap-1.5 text-[11.5px] text-emerald-border/85">
            <ShieldCheck className="h-3.5 w-3.5 text-gold-border" />
            {isWakeEngineActive
              ? 'Wake phrase active ("Hey JARVIS") · tab only'
              : "Tap-to-speak fallback (works while tab is open)"}
          </span>
        </div>
      </CardContent>
    </Card>
  );
}
