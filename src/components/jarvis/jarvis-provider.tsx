"use client";

import * as React from "react";
import { usePathname, useRouter } from "next/navigation";
import type {
  JarvisActionResult,
  JarvisDecision,
  JarvisMode,
  JarvisPendingAction,
  JarvisState,
} from "@/types/jarvis";
import {
  JARVIS_VOICE_STORAGE_KEY,
  selectJarvisMaleVoice,
  type SelectedVoiceInfo,
} from "@/lib/jarvis/voice";
import { detectWakeWord } from "@/lib/jarvis/wake-word";
import { JarvisOrb } from "@/components/jarvis/jarvis-orb";

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onstart: (() => void) | null;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

const AFFIRMATIVE_PATTERN =
  /^(yes|yeah|yep|yup|sure|confirm|confirmed|go ahead|proceed|please do|do it|save it|okay|ok|affirmative|yes please|that looks right|correct)[\s.!]*$/i;

const NEGATIVE_PATTERN =
  /^(no|nope|cancel|stop|never mind|nevermind|abort|don't|do not|no thanks|negative)[\s.!]*$/i;

function readStoredVoiceURI(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(JARVIS_VOICE_STORAGE_KEY);
  } catch {
    return null;
  }
}

function writeStoredVoiceURI(uri: string) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(JARVIS_VOICE_STORAGE_KEY, uri);
  } catch {
    // Ignore storage restrictions
  }
}

interface JarvisContextValue {
  state: JarvisState;
  mode: JarvisMode;
  statusNote: string;
  isMicActive: boolean;
  isWakeEngineActive: boolean;
  supportsSpeechRecognition: boolean;
  wakeWordMode: "browser_speech_wake" | "tap_to_speak";
  pendingAction: JarvisPendingAction | null;
  selectedVoice: {
    name: string | null;
    lang: string;
    tier: SelectedVoiceInfo["tier"];
    isConfirmedMale: boolean;
  };
  activate: () => Promise<void>;
  confirmPending: () => Promise<void>;
  cancelPending: () => void;
  disable: () => void;
}

const JarvisContext = React.createContext<JarvisContextValue | null>(null);

export function useJarvis(): JarvisContextValue {
  const ctx = React.useContext(JarvisContext);
  if (!ctx) {
    throw new Error("useJarvis must be used inside JarvisProvider.");
  }
  return ctx;
}

const AUTH_PATHS = new Set([
  "/login",
  "/register",
  "/forgot-password",
  "/reset-password",
  "/",
]);

export function JarvisProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();

  const mode: JarvisMode = AUTH_PATHS.has(pathname)
    ? "auth_onboarding"
    : "authenticated";

  const [state, setState] = React.useState<JarvisState>("INITIALIZING");
  const [statusNote, setStatusNote] = React.useState<string>("Preparing voice interface");
  const [isMicActive, setIsMicActive] = React.useState(false);
  const [isWakeEngineActive, setIsWakeEngineActive] = React.useState(false);
  const [supportsSpeechRecognition, setSupportsSpeechRecognition] = React.useState(false);
  const [pendingAction, setPendingAction] = React.useState<JarvisPendingAction | null>(null);
  const [selectedVoiceInfo, setSelectedVoiceInfo] = React.useState<
    SelectedVoiceInfo<SpeechSynthesisVoice>
  >({
    voice: null,
    voiceURI: null,
    name: null,
    lang: "en-GB",
    tier: "none",
    isConfirmedMale: false,
  });

  const recognitionRef = React.useRef<SpeechRecognitionLike | null>(null);
  const listeningPhaseRef = React.useRef<"idle" | "wake" | "command">("idle");
  const activeUtteranceRef = React.useRef<SpeechSynthesisUtterance | null>(null);
  const isSpeakingRef = React.useRef(false);
  const wakeRestartTimerRef = React.useRef<number | null>(null);
  const wakeRetryCountRef = React.useRef(0);
  const selectedVoiceRef = React.useRef<SelectedVoiceInfo<SpeechSynthesisVoice>>({
    voice: null,
    voiceURI: null,
    name: null,
    lang: "en-GB",
    tier: "none",
    isConfirmedMale: false,
  });
  const followUpContextRef = React.useRef<string | undefined>(undefined);
  const pendingActionRef = React.useRef<JarvisPendingAction | null>(null);
  const stateRef = React.useRef<JarvisState>(state);
  const modeRef = React.useRef<JarvisMode>(mode);
  const pathnameRef = React.useRef<string>(pathname);
  const disabledRef = React.useRef(false);
  const micPermissionGrantedRef = React.useRef(false);
  const startWakeListeningRef = React.useRef<() => void>(() => {});
  const startCommandListeningRef = React.useRef<() => void>(() => {});

  React.useEffect(() => {
    stateRef.current = state;
  }, [state]);

  React.useEffect(() => {
    pendingActionRef.current = pendingAction;
  }, [pendingAction]);

  React.useEffect(() => {
    modeRef.current = mode;
    pathnameRef.current = pathname;
  }, [mode, pathname]);

  const clearWakeRestartTimer = React.useCallback(() => {
    if (wakeRestartTimerRef.current !== null) {
      window.clearTimeout(wakeRestartTimerRef.current);
      wakeRestartTimerRef.current = null;
    }
  }, []);

  const stopRecognition = React.useCallback(() => {
    clearWakeRestartTimer();
    const rec = recognitionRef.current;
    if (rec) {
      rec.onstart = null;
      rec.onresult = null;
      rec.onerror = null;
      rec.onend = null;
      try {
        rec.abort();
      } catch {
        // Already stopped
      }
      recognitionRef.current = null;
    }
    listeningPhaseRef.current = "idle";
    setIsMicActive(false);
    setIsWakeEngineActive(false);
  }, [clearWakeRestartTimer]);

  const resolveAndLockVoice = React.useCallback((): SelectedVoiceInfo<SpeechSynthesisVoice> => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      return selectedVoiceRef.current;
    }
    const voices = window.speechSynthesis.getVoices();
    if (voices.length === 0) return selectedVoiceRef.current;

    const current = selectedVoiceRef.current;
    if (current.isConfirmedMale && current.voiceURI) {
      const stillAvailable = voices.find((v) => v.voiceURI === current.voiceURI);
      if (stillAvailable) return { ...current, voice: stillAvailable };
    }

    const preferredURI = current.voiceURI ?? readStoredVoiceURI();
    const chosen = selectJarvisMaleVoice(voices, preferredURI);
    selectedVoiceRef.current = chosen;
    setSelectedVoiceInfo(chosen);
    if (chosen.isConfirmedMale && chosen.voiceURI) {
      writeStoredVoiceURI(chosen.voiceURI);
    }
    return chosen;
  }, []);

  const waitForVoices = React.useCallback(
    (timeoutMs = 700): Promise<SelectedVoiceInfo<SpeechSynthesisVoice>> => {
      return new Promise((resolve) => {
        if (typeof window === "undefined" || !("speechSynthesis" in window)) {
          resolve(selectedVoiceRef.current);
          return;
        }
        if (window.speechSynthesis.getVoices().length > 0) {
          resolve(resolveAndLockVoice());
          return;
        }
        let settled = false;
        const done = () => {
          if (settled) return;
          settled = true;
          window.speechSynthesis.removeEventListener("voiceschanged", onChange);
          resolve(resolveAndLockVoice());
        };
        const onChange = () => {
          if (window.speechSynthesis.getVoices().length > 0) done();
        };
        window.speechSynthesis.addEventListener("voiceschanged", onChange);
        window.setTimeout(done, timeoutMs);
      });
    },
    [resolveAndLockVoice]
  );

  const scheduleWakeResume = React.useCallback(
    (delayMs = 350) => {
      clearWakeRestartTimer();
      if (
        disabledRef.current ||
        isSpeakingRef.current ||
        !micPermissionGrantedRef.current ||
        modeRef.current !== "authenticated" ||
        (typeof document !== "undefined" && document.hidden)
      ) {
        return;
      }
      wakeRestartTimerRef.current = window.setTimeout(() => {
        wakeRestartTimerRef.current = null;
        startWakeListeningRef.current();
      }, delayMs);
    },
    [clearWakeRestartTimer]
  );

  /**
   * Speaks text via the locked male voice while strictly suppressing wake-word
   * recognition so JARVIS never hears or triggers on its own voice.
   */
  const speak = React.useCallback(
    async (
      text: string,
      afterMode: "standby" | "command" | "permission" | "error" | "confirmation" | "followup" = "standby"
    ) => {
      // Stop microphone before speaking to prevent echo/self-triggering
      stopRecognition();
      isSpeakingRef.current = true;

      if (typeof window === "undefined" || !("speechSynthesis" in window)) {
        isSpeakingRef.current = false;
        setStatusNote(text);
        if (afterMode === "standby") {
          setState("DISABLED");
        } else if (afterMode === "command") {
          startCommandListeningRef.current();
        }
        return;
      }

      const synth = window.speechSynthesis;
      const chosenVoice =
        selectedVoiceRef.current.voice && selectedVoiceRef.current.isConfirmedMale
          ? selectedVoiceRef.current
          : await waitForVoices(700);

      await new Promise<void>((resolve) => {
        try {
          const needsSettle = synth.speaking || synth.pending;
          if (needsSettle) synth.cancel();

          const run = () => {
            const utterance = new SpeechSynthesisUtterance(text);
            activeUtteranceRef.current = utterance;
            utterance.voice = chosenVoice.voice ?? null;
            utterance.lang = chosenVoice.voice?.lang || "en-GB";
            utterance.rate = 0.96;
            utterance.pitch = 1.0;

            setState("SPEAKING");
            setStatusNote(text);

            let settled = false;
            const finish = () => {
              if (settled) return;
              settled = true;
              if (activeUtteranceRef.current === utterance) {
                activeUtteranceRef.current = null;
              }
              isSpeakingRef.current = false;
              resolve();
            };

            utterance.onend = finish;
            utterance.onerror = finish;
            synth.speak(utterance);
            window.setTimeout(finish, Math.max(4500, text.length * 95));
          };

          if (needsSettle) window.setTimeout(run, 60);
          else run();
        } catch {
          isSpeakingRef.current = false;
          setStatusNote(text);
          resolve();
        }
      });

      if (disabledRef.current) return;

      if (afterMode === "command") {
        window.setTimeout(() => startCommandListeningRef.current(), 220);
      } else if (afterMode === "confirmation") {
        setState("WAITING_FOR_CONFIRMATION");
        scheduleWakeResume(400);
      } else if (afterMode === "followup") {
        setState("COLLECTING_INFORMATION");
        window.setTimeout(() => startCommandListeningRef.current(), 280);
      } else if (afterMode === "permission") {
        setState("PERMISSION_REQUIRED");
      } else if (afterMode === "error") {
        setState("ERROR");
        scheduleWakeResume(1500);
      } else {
        // Only enter STANDBY once wake-word engine actually starts!
        setStatusNote("Resuming wake-word standby");
        scheduleWakeResume(300);
      }
    },
    [scheduleWakeResume, stopRecognition, waitForVoices]
  );

  const executeRegisteredAction = React.useCallback(
    async (
      action: JarvisPendingAction["action"],
      parameters: Record<string, unknown>,
      confirmed: boolean,
      requestId: string
    ) => {
      setState("EXECUTING_ACTION");
      setStatusNote("Executing authorized action");

      try {
        const res = await fetch("/api/jarvis/execute", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action,
            parameters,
            confirmed,
            clientRequestId: requestId,
          }),
        });

        setState("VERIFYING_ACTION");
        setStatusNote("Verifying saved outcome");

        const payload = (await res.json().catch(() => ({}))) as {
          result?: JarvisActionResult;
          error?: string;
        };

        if (res.status === 401) {
          await speak("Your session appears to have expired. Please sign in again.", "standby");
          return;
        }

        if (!payload.result) {
          await speak(payload.error ?? "I could not verify that action.", "standby");
          return;
        }

        const result = payload.result;
        if (result.verified && result.navigateTo) {
          router.push(result.navigateTo);
          router.refresh();
        } else if (
          result.verified &&
          (action === "update_profile" ||
            action === "create_task" ||
            action === "create_project" ||
            action === "add_learning_resource" ||
            action === "update_portfolio" ||
            action === "analyze_resume" ||
            action === "analyze_skill_gaps")
        ) {
          router.refresh();
        }

        await speak(result.spokenSummary, "standby");
      } catch {
        await speak(
          "A network error prevented verification. Nothing has been assumed saved.",
          "error"
        );
      }
    },
    [router, speak]
  );

  const processUtterance = React.useCallback(
    async (utterance: string) => {
      const cleaned = utterance.trim();
      if (!cleaned) {
        scheduleWakeResume(250);
        return;
      }

      const currentPending = pendingActionRef.current;
      if (currentPending) {
        if (AFFIRMATIVE_PATTERN.test(cleaned)) {
          setPendingAction(null);
          await executeRegisteredAction(
            currentPending.action,
            currentPending.parameters,
            true,
            currentPending.requestId
          );
          return;
        }
        if (NEGATIVE_PATTERN.test(cleaned)) {
          setPendingAction(null);
          followUpContextRef.current = undefined;
          await speak("Understood. Action cancelled.", "standby");
          return;
        }
      }

      setState("PROCESSING");
      setStatusNote("Interpreting request");

      try {
        const res = await fetch("/api/jarvis/command", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            utterance: cleaned,
            mode: modeRef.current,
            currentPath: pathnameRef.current,
            followUpContext: followUpContextRef.current,
            pendingActionSummary: currentPending?.summary,
          }),
        });

        const payload = (await res.json().catch(() => ({}))) as {
          decision?: JarvisDecision;
          error?: string;
        };

        if (res.status === 401) {
          await speak("Your session has expired. Please sign in again.", "standby");
          return;
        }

        if (!res.ok || !payload.decision) {
          await speak(
            payload.error ?? "Unable to process that request right now.",
            "error"
          );
          return;
        }

        const decision = payload.decision;

        if (decision.intent === "confirm" && currentPending) {
          setPendingAction(null);
          await executeRegisteredAction(
            currentPending.action,
            currentPending.parameters,
            true,
            currentPending.requestId
          );
          return;
        }

        if (decision.intent === "follow_up") {
          const question = decision.followUpQuestion ?? decision.spokenResponse;
          const prev = followUpContextRef.current ? `${followUpContextRef.current} | ` : "";
          followUpContextRef.current = `${prev}Student said: "${cleaned}" | JARVIS asked: "${question}"`.slice(
            -550
          );
          await speak(decision.spokenResponse, "followup");
          return;
        }

        followUpContextRef.current = undefined;

        if (decision.intent === "action" && decision.action) {
          setPendingAction(null);
          const requestId =
            typeof crypto !== "undefined" && "randomUUID" in crypto
              ? crypto.randomUUID()
              : `req-${Date.now()}`;

          if (decision.requiresConfirmation) {
            const prompt =
              decision.confirmationPrompt ??
              decision.spokenResponse ??
              "Please confirm before I save this change.";
            setPendingAction({
              action: decision.action,
              parameters: decision.parameters ?? {},
              summary: prompt,
              requestId,
            });
            await speak(prompt, "confirmation");
            return;
          }

          await executeRegisteredAction(
            decision.action,
            decision.parameters ?? {},
            true,
            requestId
          );
          return;
        }

        await speak(decision.spokenResponse, "standby");
      } catch {
        await speak(
          "I could not reach the server. Please check your connection and try again.",
          "error"
        );
      }
    },
    [executeRegisteredAction, scheduleWakeResume, speak]
  );

  const startCommandListening = React.useCallback(() => {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setState("DISABLED");
      setIsWakeEngineActive(false);
      setStatusNote("Browser voice API unavailable");
      return;
    }
    if (isSpeakingRef.current || listeningPhaseRef.current === "command") return;
    stopRecognition();

    const recognition = new Ctor();
    recognition.lang = "en-GB";
    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    let handled = false;
    listeningPhaseRef.current = "command";
    recognitionRef.current = recognition;

    recognition.onstart = () => {
      setIsMicActive(true);
      setIsWakeEngineActive(false);
      setState("COMMAND_LISTENING");
      setStatusNote("Listening for your command");
    };

    recognition.onresult = (event) => {
      handled = true;
      let transcript = "";
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        if (event.results[i]?.isFinal) {
          transcript += event.results[i]?.[0]?.transcript ?? "";
        }
      }
      stopRecognition();
      const wakeCheck = detectWakeWord(transcript);
      const cleaned = wakeCheck.detected ? wakeCheck.trailingCommand : transcript.trim();
      void processUtterance(cleaned);
    };

    recognition.onerror = (event) => {
      stopRecognition();
      if (event.error === "not-allowed" || event.error === "service-not-allowed") {
        micPermissionGrantedRef.current = false;
        setState("PERMISSION_REQUIRED");
        setStatusNote("Microphone permission required");
        return;
      }
      if (event.error === "no-speech" || event.error === "aborted") {
        scheduleWakeResume(300);
        return;
      }
      setState("RECOVERING");
      setStatusNote("Recovering microphone");
      scheduleWakeResume(900);
    };

    recognition.onend = () => {
      if (recognitionRef.current === recognition) {
        recognitionRef.current = null;
        listeningPhaseRef.current = "idle";
        setIsMicActive(false);
      }
      if (!handled && !isSpeakingRef.current && stateRef.current === "COMMAND_LISTENING") {
        scheduleWakeResume(300);
      }
    };

    try {
      recognition.start();
    } catch {
      stopRecognition();
      setState("RECOVERING");
      setStatusNote("Resetting microphone");
      scheduleWakeResume(1000);
    }
  }, [processUtterance, scheduleWakeResume, stopRecognition]);

  const startWakeListening = React.useCallback(() => {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setState("DISABLED");
      setIsWakeEngineActive(false);
      setStatusNote("Voice API unavailable in this browser");
      return;
    }
    if (
      disabledRef.current ||
      isSpeakingRef.current ||
      !micPermissionGrantedRef.current ||
      modeRef.current !== "authenticated" ||
      (typeof document !== "undefined" && document.hidden)
    ) {
      setIsWakeEngineActive(false);
      if (disabledRef.current) {
        setState("DISABLED");
        setStatusNote("Voice paused");
      }
      return;
    }
    // Strictly prevent duplicate listeners
    if (listeningPhaseRef.current !== "idle") return;

    const recognition = new Ctor();
    recognition.lang = "en-GB";
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;

    listeningPhaseRef.current = "wake";
    recognitionRef.current = recognition;

    recognition.onstart = () => {
      wakeRetryCountRef.current = 0;
      setIsWakeEngineActive(true);
      setIsMicActive(false);
      if (stateRef.current !== "WAITING_FOR_CONFIRMATION") {
        setState("STANDBY");
        setStatusNote('Say "Hey JARVIS"');
      }
    };

    recognition.onresult = (event) => {
      if (isSpeakingRef.current) return;
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const res = event.results[i];
        const text = res?.[0]?.transcript ?? "";
        const match = detectWakeWord(text);
        if (match.detected) {
          stopRecognition();
          setState("WAKE_WORD_DETECTED");
          setStatusNote("Wake phrase detected");
          if (match.trailingCommand.length >= 2 && res?.isFinal) {
            void processUtterance(match.trailingCommand);
          } else {
            void speak("Yes? I am listening.", "command");
          }
          return;
        }
      }
    };

    recognition.onerror = (event) => {
      stopRecognition();
      if (event.error === "not-allowed" || event.error === "service-not-allowed") {
        micPermissionGrantedRef.current = false;
        setState("PERMISSION_REQUIRED");
        setStatusNote("Microphone permission denied");
        return;
      }
      if (event.error === "audio-capture") {
        setState("ERROR");
        setStatusNote("No microphone detected");
        return;
      }
      if (event.error === "no-speech" || event.error === "aborted") {
        scheduleWakeResume(400);
        return;
      }
      // Bounded exponential backoff on transient network/recognition failures
      wakeRetryCountRef.current += 1;
      if (wakeRetryCountRef.current > 5) {
        setIsWakeEngineActive(false);
        setState("ERROR");
        setStatusNote("Wake listener paused — tap mic to retry");
        return;
      }
      const delay = Math.min(8000, 800 * Math.pow(1.6, wakeRetryCountRef.current));
      setState("RECOVERING");
      setStatusNote("Restarting wake listener");
      scheduleWakeResume(delay);
    };

    recognition.onend = () => {
      if (recognitionRef.current === recognition) {
        recognitionRef.current = null;
        listeningPhaseRef.current = "idle";
        setIsWakeEngineActive(false);
      }
      if (!disabledRef.current && !isSpeakingRef.current && modeRef.current === "authenticated") {
        scheduleWakeResume(350);
      }
    };

    try {
      recognition.start();
    } catch {
      stopRecognition();
      wakeRetryCountRef.current += 1;
      if (wakeRetryCountRef.current > 5) {
        setIsWakeEngineActive(false);
        setState("ERROR");
        setStatusNote("Wake listener paused — tap mic to retry");
        return;
      }
      setState("RECOVERING");
      setStatusNote("Waiting for microphone");
      scheduleWakeResume(Math.min(6000, 1000 * wakeRetryCountRef.current));
    }
  }, [processUtterance, scheduleWakeResume, speak, stopRecognition]);

  React.useEffect(() => {
    startWakeListeningRef.current = startWakeListening;
    startCommandListeningRef.current = startCommandListening;
  }, [startWakeListening, startCommandListening]);

  const activate = React.useCallback(async () => {
    disabledRef.current = false;

    if (listeningPhaseRef.current === "command") {
      stopRecognition();
      scheduleWakeResume(250);
      return;
    }

    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
      activeUtteranceRef.current = null;
      isSpeakingRef.current = false;
    }

    if (!supportsSpeechRecognition) {
      setState("DISABLED");
      setStatusNote("Use Chrome or Edge for voice input");
      return;
    }

    if (
      !micPermissionGrantedRef.current &&
      typeof navigator !== "undefined" &&
      navigator.mediaDevices?.getUserMedia
    ) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        stream.getTracks().forEach((track) => track.stop());
        micPermissionGrantedRef.current = true;
      } catch (err) {
        const name = err instanceof Error ? err.name : "";
        setIsWakeEngineActive(false);
        if (name === "NotFoundError" || name === "DevicesNotFoundError") {
          setState("ERROR");
          setStatusNote("No microphone found");
          return;
        }
        setState("PERMISSION_REQUIRED");
        setStatusNote("Microphone permission denied");
        return;
      }
    }

    stopRecognition();
    setState("WAKE_WORD_DETECTED");
    setStatusNote("Activating");
    startCommandListening();
  }, [scheduleWakeResume, startCommandListening, stopRecognition, supportsSpeechRecognition]);

  const confirmPending = React.useCallback(async () => {
    const actionToRun = pendingActionRef.current;
    if (!actionToRun) return;
    setPendingAction(null);
    await executeRegisteredAction(
      actionToRun.action,
      actionToRun.parameters,
      true,
      actionToRun.requestId
    );
  }, [executeRegisteredAction]);

  const cancelPending = React.useCallback(() => {
    setPendingAction(null);
    followUpContextRef.current = undefined;
    void speak("Understood. Action cancelled.", "standby");
  }, [speak]);

  const disable = React.useCallback(() => {
    disabledRef.current = true;
    stopRecognition();
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
      activeUtteranceRef.current = null;
      isSpeakingRef.current = false;
    }
    setPendingAction(null);
    followUpContextRef.current = undefined;
    setState("DISABLED");
    setStatusNote("Voice paused");
  }, [stopRecognition]);

  // One-time initialization + visibility & permission lifecycle
  React.useEffect(() => {
    const supported = Boolean(getSpeechRecognitionCtor());
    setSupportsSpeechRecognition(supported);

    const onVoicesChanged = () => resolveAndLockVoice();
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      resolveAndLockVoice();
      window.speechSynthesis.addEventListener("voiceschanged", onVoicesChanged);
    }

    if (!supported) {
      setState("DISABLED");
      setStatusNote("Browser voice API unavailable");
      return () => {
        if (typeof window !== "undefined" && "speechSynthesis" in window) {
          window.speechSynthesis.removeEventListener("voiceschanged", onVoicesChanged);
        }
        stopRecognition();
      };
    }

    const onVisibility = () => {
      if (document.hidden) {
        stopRecognition();
        if (!disabledRef.current) {
          setState("DISABLED");
          setStatusNote("Paused while tab is hidden");
        }
      } else if (!disabledRef.current && micPermissionGrantedRef.current && modeRef.current === "authenticated") {
        scheduleWakeResume(300);
      }
    };
    document.addEventListener("visibilitychange", onVisibility);

    let permStatus: PermissionStatus | null = null;
    if (navigator.permissions?.query) {
      navigator.permissions
        .query({ name: "microphone" as PermissionName })
        .then((perm) => {
          permStatus = perm;
          const apply = () => {
            if (perm.state === "granted") {
              micPermissionGrantedRef.current = true;
              if (modeRef.current === "authenticated" && !disabledRef.current) {
                scheduleWakeResume(200);
              } else {
                setState("STANDBY");
                setStatusNote("Tap to speak");
              }
            } else {
              micPermissionGrantedRef.current = false;
              stopRecognition();
              setState("PERMISSION_REQUIRED");
              setStatusNote("Tap to enable microphone");
            }
          };
          apply();
          perm.onchange = apply;
        })
        .catch(() => {
          setState("PERMISSION_REQUIRED");
          setStatusNote("Tap to enable microphone");
        });
    } else {
      setState("PERMISSION_REQUIRED");
      setStatusNote("Tap to enable microphone");
    }

    return () => {
      if (permStatus) permStatus.onchange = null;
      document.removeEventListener("visibilitychange", onVisibility);
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.removeEventListener("voiceschanged", onVoicesChanged);
      }
      stopRecognition();
    };
  }, [resolveAndLockVoice, scheduleWakeResume, stopRecognition]);

  // Start/stop wake engine cleanly when moving between auth and authenticated routes
  React.useEffect(() => {
    if (!supportsSpeechRecognition || disabledRef.current) return;
    if (mode === "authenticated" && micPermissionGrantedRef.current && !isSpeakingRef.current) {
      scheduleWakeResume(250);
    } else if (mode === "auth_onboarding") {
      stopRecognition();
      setIsWakeEngineActive(false);
    }
  }, [mode, scheduleWakeResume, stopRecognition, supportsSpeechRecognition]);

  const value = React.useMemo<JarvisContextValue>(
    () => ({
      state,
      mode,
      statusNote,
      isMicActive,
      isWakeEngineActive,
      supportsSpeechRecognition,
      wakeWordMode:
        supportsSpeechRecognition && isWakeEngineActive
          ? "browser_speech_wake"
          : "tap_to_speak",
      pendingAction,
      selectedVoice: {
        name: selectedVoiceInfo.name,
        lang: selectedVoiceInfo.lang,
        tier: selectedVoiceInfo.tier,
        isConfirmedMale: selectedVoiceInfo.isConfirmedMale,
      },
      activate,
      confirmPending,
      cancelPending,
      disable,
    }),
    [
      state,
      mode,
      statusNote,
      isMicActive,
      isWakeEngineActive,
      supportsSpeechRecognition,
      pendingAction,
      selectedVoiceInfo.name,
      selectedVoiceInfo.lang,
      selectedVoiceInfo.tier,
      selectedVoiceInfo.isConfirmedMale,
      activate,
      confirmPending,
      cancelPending,
      disable,
    ]
  );

  return (
    <JarvisContext.Provider value={value}>
      {children}
      <JarvisOrb />
    </JarvisContext.Provider>
  );
}
