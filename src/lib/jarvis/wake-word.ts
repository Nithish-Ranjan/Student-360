export interface WakeWordMatch {
  detected: boolean;
  trailingCommand: string;
}

/**
 * Matches "Hey JARVIS" and common browser SpeechRecognition phonetic variants
 * without falsely triggering on unrelated words.
 */
const WAKE_WORD_REGEX =
  /\b(?:hey|hi|ok|okay|yo|hello|a)[\s,]+jarv(?:is|es|us|s)\b[\s,.!?]*/i;

export function detectWakeWord(rawTranscript: string): WakeWordMatch {
  if (!rawTranscript || rawTranscript.trim().length === 0) {
    return { detected: false, trailingCommand: "" };
  }
  const match = rawTranscript.match(WAKE_WORD_REGEX);
  if (!match || match.index === undefined) {
    return { detected: false, trailingCommand: "" };
  }
  const trailing = rawTranscript
    .slice(match.index + match[0].length)
    .trim();
  return {
    detected: true,
    trailingCommand: trailing,
  };
}
