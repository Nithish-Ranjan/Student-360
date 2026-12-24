"use client";

import * as React from "react";
import { useJarvis } from "@/components/jarvis/jarvis-provider";
import { Badge } from "@/components/ui/card";

export function JarvisVoiceStatus() {
  const { selectedVoice } = useJarvis();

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
    <div className="flex items-start justify-between gap-4 py-2 border-t border-border-subtle">
      <div>
        <p className="font-medium text-ink">JARVIS voice synthesis</p>
        <p className="text-xs text-ink-muted">
          Locked consistently to: {label}
          {selectedVoice.tier === "fallback"
            ? " (no confirmed male British/Indian voice available in this browser)"
            : ""}
        </p>
      </div>
      <Badge variant={tierBadge.variant} className="shrink-0">
        {tierBadge.text}
      </Badge>
    </div>
  );
}
