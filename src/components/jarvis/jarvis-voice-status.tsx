"use client";

import * as React from "react";
import { useJarvis } from "@/components/jarvis/jarvis-provider";
import { Badge } from "@/components/ui/card";
import { TextDecode } from "@/components/ui/motion";

export function JarvisVoiceStatus() {
  const { selectedVoice, isWakeEngineActive, wakeWordMode } = useJarvis();

  const label = selectedVoice.name
    ? `${selectedVoice.name} (${selectedVoice.lang})`
    : "Loading browser voices...";

  const tierBadge =
    selectedVoice.tier === "en-gb-male"
      ? { text: "British male", variant: "success" as const }
      : selectedVoice.tier === "en-in-male"
      ? { text: "Indian male", variant: "success" as const }
      : selectedVoice.tier === "en-other-male"
      ? { text: "English male", variant: "neutral" as const }
      : selectedVoice.tier === "fallback"
      ? { text: "Fallback voice", variant: "gold" as const }
      : { text: "Unavailable", variant: "neutral" as const };

  return (
    <div className="space-y-3 border-t border-border-subtle pt-3">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="font-medium text-ink">Automatic wake-word detection</p>
          <p className="text-xs text-ink-muted">
            {wakeWordMode === "browser_speech_wake" && isWakeEngineActive
              ? 'Active via browser SpeechRecognition listening for "Hey JARVIS" while this tab is open and visible.'
              : "Not actively listening (paused, tab hidden, or awaiting microphone permission). Tap the JARVIS orb to speak anytime."}
          </p>
        </div>
        <Badge variant={isWakeEngineActive ? "success" : "neutral"} className="shrink-0">
          {isWakeEngineActive ? "Wake active" : "Tap fallback"}
        </Badge>
      </div>
      <div className="flex items-start justify-between gap-4 pt-2 border-t border-border-subtle">
        <div>
          <p className="font-medium text-ink">JARVIS voice synthesis</p>
          <p className="text-xs text-ink-muted">
            Locked consistently to: <TextDecode text={label} />
            {selectedVoice.tier === "fallback"
              ? " (no confirmed male British/Indian voice available in this browser)"
              : ""}
          </p>
        </div>
        <Badge variant={tierBadge.variant} className="shrink-0">
          {tierBadge.text}
        </Badge>
      </div>
    </div>
  );
}
