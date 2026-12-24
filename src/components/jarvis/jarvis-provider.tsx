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

function selectRefinedBritishVoice(): SpeechSynthesisVoice | null {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return null;
  const voices = window.speechSynthesis.getVoices();
  if (voices.length === 0) return null;

  const preferred = [
    "Google UK English Male",
    "Daniel",
    "Arthur",
    "Oliver",
    "George",
  ];
  for (const name of preferred) {
    const match = voices.find((v) => v.name.toLowerCase().includes(name.toLowerCase()));
    if (match) return match;
  }

  return (
    voices.find((v) => v.lang.toLowerCase() === "en-gb") ??
    voices.find((v) => v.lang.toLowerCase().startsWith("en")) ??
    null
  );
}

interface JarvisContextValue {
  state: JarvisState;
  mode: JarvisMode;
  statusNote: string;
  isMicActive: boolean;
  supportsSpeechRecognition: boolean;
  wakeWordMode: "browser_speech" | "tap_to_speak";
  pendingAction: JarvisPendingAction | null;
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

  const recognitionRef = React.useRef<SpeechRecognitionLike | null>(null);
  const activeSessionRef = React.useRef(false);
  const followUpContextRef = React.useRef<string | undefined>(undefined);
  const stateRef = React.useRef<JarvisState>(state);
  const modeRef = React.useRef<JarvisMode>(mode);
  const pathnameRef = React.useRef<string>(pathname);
  const disabledRef = React.useRef(false);

  React.useEffect(() => {
    stateRef.current = state;
  }, [state]);

  React.useEffect(() => {
    modeRef.current = mode;
    pathnameRef.current = pathname;
  }, [mode, pathname]);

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

  const speak = React.useCallback((text: string, nextState: JarvisState = "STANDBY") => {
    return new Promise<void>((resolve) => {
      if (typeof window === "undefined" || !("speechSynthesis" in window)) {
        setState(nextState);
        resolve();
        return;
      }

      try {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = "en-GB";
        utterance.rate = 0.94;
        utterance.pitch = 0.9;
        const voice = selectRefinedBritishVoice();
        if (voice) utterance.voice = voice;

        setState("SPEAKING");
        setStatusNote(text);

        let settled = false;
        const finish = () => {
          if (settled) return;
          settled = true;
          if (!disabledRef.current) {
            setState(nextState);
          }
          resolve();
        };

        utterance.onend = finish;
        utterance.onerror = finish;
        window.speechSynthesis.speak(utterance);

        // Safety timeout in case a browser never fires onend
        window.setTimeout(finish, Math.max(4000, text.length * 90));
      } catch {
        setState(nextState);
        resolve();
      }
    });
  }, []);

  const executeRegisteredAction = React.useCallback(
    async (
      action: JarvisPendingAction["action"],
      parameters: Record<string, unknown>,
      confirmed: boolean,
      requestId: string
    ) => {
      setState("EXECUTING_ACTION");
      setStatusNote("Executing authorized action");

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

      const payload = (await res.json()) as {
        result?: JarvisActionResult;
        error?: string;
      };

      if (!res.ok || !payload.result) {
        const message =
          payload.error ?? "I could not verify that action. Please try again.";
        await speak(message, "STANDBY");
        return;
      }

      const result = payload.result;
      if (result.navigateTo) {
        router.push(result.navigateTo);
      } else if (result.verified && (action === "update_profile" || action === "create_task")) {
        router.refresh();
      }

      await speak(result.spokenSummary, "STANDBY");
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
          }),
        });

        const payload = (await res.json()) as {
          decision?: JarvisDecision;
          error?: string;
        };

        if (!res.ok || !payload.decision) {
          setState("ERROR");
          const msg = payload.error ?? "Unable to process that request right now.";
          await speak(msg, "STANDBY");
          return;
        }

        const decision = payload.decision;

        if (decision.intent === "follow_up") {
          followUpContextRef.current = decision.followUpQuestion ?? decision.spokenResponse;
          await speak(decision.spokenResponse, "COLLECTING_INFORMATION");
          setStatusNote(decision.followUpQuestion ?? "Tap JARVIS to reply");
          return;
        }

        followUpContextRef.current = undefined;

        if (decision.intent === "action" && decision.action) {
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
        setState("RECOVERING");
        setStatusNote("Recovering from a connection issue");
        window.setTimeout(() => {
          if (!disabledRef.current) {
            setState("STANDBY");
            setStatusNote("Ready when you are");
          }
        }, 1200);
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
        setState("PERMISSION_REQUIRED");
        setStatusNote("Microphone permission required");
        return;
      }
      if (event.error === "no-speech") {
        setState("STANDBY");
        setStatusNote("No speech detected");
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
  }, [processUtterance, stopRecognition]);

  const activate = React.useCallback(async () => {
    disabledRef.current = false;
    if (isMicActive) {
      stopRecognition();
      setState("STANDBY");
      setStatusNote("Ready when you are");
      return;
    }

    if (!supportsSpeechRecognition) {
      setState("DISABLED");
      setStatusNote("Use Chrome or Edge for browser voice input");
      return;
    }

    if (typeof navigator !== "undefined" && navigator.mediaDevices?.getUserMedia) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        stream.getTracks().forEach((track) => track.stop());
      } catch {
        setState("PERMISSION_REQUIRED");
        setStatusNote("Microphone permission denied");
        return;
      }
    }

    setState("WAKE_WORD_DETECTED");
    setStatusNote("Activating");
    startCommandListening();
  }, [isMicActive, startCommandListening, stopRecognition, supportsSpeechRecognition]);

  const confirmPending = React.useCallback(async () => {
    if (!pendingAction) return;
    const actionToRun = pendingAction;
    setPendingAction(null);
    await executeRegisteredAction(
      actionToRun.action,
      actionToRun.parameters,
      true,
      actionToRun.requestId
    );
  }, [executeRegisteredAction, pendingAction]);

  const cancelPending = React.useCallback(() => {
    setPendingAction(null);
    void speak("Understood. Action cancelled.", "STANDBY");
  }, [speak]);

  const disable = React.useCallback(() => {
    disabledRef.current = true;
    stopRecognition();
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setPendingAction(null);
    setState("DISABLED");
    setStatusNote("Voice paused");
  }, [stopRecognition]);

  // One-time initialization across the app lifetime
  React.useEffect(() => {
    const supported = Boolean(getSpeechRecognitionCtor());
    setSupportsSpeechRecognition(supported);

    if (!supported) {
      setState("DISABLED");
      setStatusNote("Browser voice API unavailable");
      return;
    }

    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.getVoices();
    }

    if (navigator.permissions?.query) {
      navigator.permissions
        .query({ name: "microphone" as PermissionName })
        .then((perm) => {
          if (perm.state === "granted") {
            setState("STANDBY");
            setStatusNote("Tap to speak");
          } else {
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
      stopRecognition();
    };
  }, [stopRecognition]);

  const value: JarvisContextValue = {
    state,
    mode,
    statusNote,
    isMicActive,
    supportsSpeechRecognition,
    wakeWordMode: "tap_to_speak",
    pendingAction,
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
