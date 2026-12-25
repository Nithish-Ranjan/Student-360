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
    // Ignore storage quota/privacy mode restrictions
  }
}

interface JarvisContextValue {
  state: JarvisState;
  mode: JarvisMode;
  statusNote: string;
  isMicActive: boolean;
  supportsSpeechRecognition: boolean;
  wakeWordMode: "browser_speech" | "tap_to_speak";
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
  const activeSessionRef = React.useRef(false);
  const activeUtteranceRef = React.useRef<SpeechSynthesisUtterance | null>(null);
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

  const resolveAndLockVoice = React.useCallback((): SelectedVoiceInfo<SpeechSynthesisVoice> => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      return selectedVoiceRef.current;
    }

    const voices = window.speechSynthesis.getVoices();
    if (voices.length === 0) {
      return selectedVoiceRef.current;
    }

    // Once a confirmed male voice is locked for this session, reuse it consistently
    // so voices never switch randomly between responses.
    const current = selectedVoiceRef.current;
    if (current.isConfirmedMale && current.voiceURI) {
      const stillAvailable = voices.find((v) => v.voiceURI === current.voiceURI);
      if (stillAvailable) {
        return { ...current, voice: stillAvailable };
      }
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

        const existing = window.speechSynthesis.getVoices();
        if (existing.length > 0) {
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
          if (window.speechSynthesis.getVoices().length > 0) {
            done();
          }
        };

        window.speechSynthesis.addEventListener("voiceschanged", onChange);
        window.setTimeout(done, timeoutMs);
      });
    },
    [resolveAndLockVoice]
  );

  const stopRecognition = React.useCallback(() => {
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
    activeSessionRef.current = false;
    setIsMicActive(false);
  }, []);

  const speak = React.useCallback(
    async (text: string, nextState: JarvisState = "STANDBY") => {
      if (typeof window === "undefined" || !("speechSynthesis" in window)) {
        setStatusNote(text);
        setState(nextState);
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
          if (needsSettle) {
            synth.cancel();
          }

          const startSpeaking = () => {
            const utterance = new SpeechSynthesisUtterance(text);
            activeUtteranceRef.current = utterance;

            if (chosenVoice.voice) {
              utterance.voice = chosenVoice.voice;
              utterance.lang = chosenVoice.voice.lang || "en-GB";
            } else {
              utterance.lang = "en-GB";
            }

            // Natural calm speaking cadence without pitch-shifting a voice to fake gender.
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
              if (!disabledRef.current) {
                setState(nextState);
              }
              resolve();
            };

            utterance.onend = finish;
            utterance.onerror = finish;
            synth.speak(utterance);

            // Safety timeout in case a browser never fires onend
            window.setTimeout(finish, Math.max(4500, text.length * 95));
          };

          if (needsSettle) {
            window.setTimeout(startSpeaking, 60);
          } else {
            startSpeaking();
          }
        } catch {
          setStatusNote(text);
          setState(nextState);
          resolve();
        }
      });
    },
    [waitForVoices]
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
          await speak(
            "Your session appears to have expired. Please sign in again.",
            "STANDBY"
          );
          return;
        }

        if (!payload.result) {
          const message =
            payload.error ?? "I could not verify that action. Please try again.";
          await speak(message, "STANDBY");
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

        await speak(result.spokenSummary, "STANDBY");
      } catch {
        setState("ERROR");
        await speak(
          "I encountered a network error before I could verify that action. Nothing has been assumed saved.",
          "STANDBY"
        );
      }
    },
    [router, speak]
  );

  const processUtterance = React.useCallback(
    async (utterance: string) => {
      const cleaned = utterance.trim();
      if (!cleaned) {
        setState("STANDBY");
        setStatusNote("Ready when you are");
        return;
      }

      // Direct voice confirmation/cancellation when a mutating action is awaiting approval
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
          await speak("Understood. Action cancelled.", "STANDBY");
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
          setState("ERROR");
          await speak(
            "Your session appears to have expired. Please sign in again.",
            "STANDBY"
          );
          return;
        }

        if (!res.ok || !payload.decision) {
          setState("ERROR");
          const msg =
            payload.error ?? "Unable to process that request right now. Please try again.";
          await speak(msg, "STANDBY");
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
          await speak(decision.spokenResponse, "COLLECTING_INFORMATION");
          setStatusNote("Tap JARVIS to answer");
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
            await speak(prompt, "WAITING_FOR_CONFIRMATION");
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

        await speak(decision.spokenResponse, "STANDBY");
      } catch {
        setState("ERROR");
        await speak(
          "I could not reach the server. Please check your internet connection and try again.",
          "STANDBY"
        );
      }
    },
    [executeRegisteredAction, speak]
  );

  const startCommandListening = React.useCallback(() => {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setState("DISABLED");
      setStatusNote("Voice input is unavailable in this browser");
      return;
    }

    // Strictly prevent duplicate microphone listeners
    if (activeSessionRef.current) return;
    stopRecognition();

    const recognition = new Ctor();
    recognition.lang = "en-GB";
    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    let handledResult = false;
    activeSessionRef.current = true;
    recognitionRef.current = recognition;

    recognition.onstart = () => {
      setIsMicActive(true);
      setState("COMMAND_LISTENING");
      setStatusNote("Listening now");
    };

    recognition.onresult = (event) => {
      handledResult = true;
      let transcript = "";
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const result = event.results[i];
        if (result?.isFinal) {
          transcript += result[0]?.transcript ?? "";
        }
      }
      stopRecognition();
      const cleaned = transcript.replace(/^\s*hey[\s,]+jarvis[\s,]*/i, "").trim();
      void processUtterance(cleaned);
    };

    recognition.onerror = (event) => {
      stopRecognition();
      if (event.error === "not-allowed" || event.error === "service-not-allowed") {
        micPermissionGrantedRef.current = false;
        setState("PERMISSION_REQUIRED");
        setStatusNote("Microphone permission denied");
        void speak(
          "Microphone access is blocked. Please allow microphone permission in your browser settings.",
          "PERMISSION_REQUIRED"
        );
        return;
      }
      if (event.error === "audio-capture") {
        setState("ERROR");
        setStatusNote("No microphone found");
        void speak("I could not detect a microphone on this device.", "ERROR");
        return;
      }
      if (event.error === "network") {
        setState("ERROR");
        setStatusNote("Speech recognition network issue");
        void speak(
          "Speech recognition encountered a network error. Please check your connection.",
          "STANDBY"
        );
        return;
      }
      if (event.error === "no-speech") {
        setState("STANDBY");
        setStatusNote("No speech detected");
        return;
      }
      if (event.error === "aborted") {
        setState("STANDBY");
        setStatusNote("Ready when you are");
        return;
      }
      setState("ERROR");
      setStatusNote("Microphone interrupted");
      window.setTimeout(() => {
        if (!disabledRef.current) {
          setState("STANDBY");
          setStatusNote("Ready when you are");
        }
      }, 1800);
    };

    recognition.onend = () => {
      activeSessionRef.current = false;
      recognitionRef.current = null;
      setIsMicActive(false);
      if (!handledResult && stateRef.current === "COMMAND_LISTENING") {
        setState("STANDBY");
        setStatusNote("Ready when you are");
      }
    };

    try {
      recognition.start();
    } catch {
      stopRecognition();
      setState("RECOVERING");
      setStatusNote("Resetting microphone");
      window.setTimeout(() => {
        if (!disabledRef.current) {
          setState("STANDBY");
          setStatusNote("Ready when you are");
        }
      }, 1000);
    }
  }, [processUtterance, speak, stopRecognition]);

  const activate = React.useCallback(async () => {
    disabledRef.current = false;

    if (isMicActive) {
      stopRecognition();
      setState("STANDBY");
      setStatusNote("Ready when you are");
      return;
    }

    // Stop any ongoing speech cleanly before listening so TTS doesn't bleed into the mic
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
      activeUtteranceRef.current = null;
    }

    if (!supportsSpeechRecognition) {
      setState("DISABLED");
      setStatusNote("Use Chrome or Edge for browser voice input");
      return;
    }

    // Skip redundant getUserMedia probe once permission is already granted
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
        const errorName = err instanceof Error ? err.name : "";
        if (errorName === "NotFoundError" || errorName === "DevicesNotFoundError") {
          setState("ERROR");
          setStatusNote("No microphone found");
          void speak("No microphone was detected on this device.", "ERROR");
          return;
        }
        if (errorName === "NotReadableError" || errorName === "TrackStartError") {
          setState("ERROR");
          setStatusNote("Microphone is in use");
          void speak(
            "Your microphone appears to be in use by another application.",
            "ERROR"
          );
          return;
        }
        setState("PERMISSION_REQUIRED");
        setStatusNote("Microphone permission denied");
        void speak(
          "Microphone permission is required for voice commands. Please enable it in your browser settings.",
          "PERMISSION_REQUIRED"
        );
        return;
      }
    }

    setState("WAKE_WORD_DETECTED");
    setStatusNote("Activating");
    startCommandListening();
  }, [isMicActive, speak, startCommandListening, stopRecognition, supportsSpeechRecognition]);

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
    void speak("Understood. Action cancelled.", "STANDBY");
  }, [speak]);

  const disable = React.useCallback(() => {
    disabledRef.current = true;
    stopRecognition();
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
      activeUtteranceRef.current = null;
    }
    setPendingAction(null);
    followUpContextRef.current = undefined;
    setState("DISABLED");
    setStatusNote("Voice paused");
  }, [stopRecognition]);

  // One-time initialization across the app lifetime
  React.useEffect(() => {
    const supported = Boolean(getSpeechRecognitionCtor());
    setSupportsSpeechRecognition(supported);

    const handleVoicesChanged = () => {
      resolveAndLockVoice();
    };

    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      resolveAndLockVoice();
      window.speechSynthesis.addEventListener("voiceschanged", handleVoicesChanged);
    }

    if (!supported) {
      setState("DISABLED");
      setStatusNote("Browser voice API unavailable");
      return () => {
        if (typeof window !== "undefined" && "speechSynthesis" in window) {
          window.speechSynthesis.removeEventListener("voiceschanged", handleVoicesChanged);
        }
        stopRecognition();
      };
    }

    if (navigator.permissions?.query) {
      navigator.permissions
        .query({ name: "microphone" as PermissionName })
        .then((perm) => {
          if (perm.state === "granted") {
            micPermissionGrantedRef.current = true;
            setState("STANDBY");
            setStatusNote("Tap to speak");
          } else {
            micPermissionGrantedRef.current = false;
            setState("PERMISSION_REQUIRED");
            setStatusNote("Tap to enable microphone");
          }
        })
        .catch(() => {
          setState("STANDBY");
          setStatusNote("Tap to speak");
        });
    } else {
      setState("STANDBY");
      setStatusNote("Tap to speak");
    }

    return () => {
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.removeEventListener("voiceschanged", handleVoicesChanged);
      }
      stopRecognition();
    };
  }, [resolveAndLockVoice, stopRecognition]);

  const value: JarvisContextValue = {
    state,
    mode,
    statusNote,
    isMicActive,
    supportsSpeechRecognition,
    wakeWordMode: "tap_to_speak",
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
  };

  return (
    <JarvisContext.Provider value={value}>
      {children}
      <JarvisOrb />
    </JarvisContext.Provider>
  );
}
