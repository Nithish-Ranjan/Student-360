import type { JarvisDecision } from "@/types/jarvis";

/**
 * Deterministic zero-token router for unmistakable JARVIS commands.
 * Eliminates unnecessary Gemini API calls for simple navigation, dialog opening,
 * and direct read commands, reducing latency and token spend.
 */
export function matchFastPathCommand(rawUtterance: string): JarvisDecision | null {
  const s = rawUtterance.trim().toLowerCase().replace(/[.!?]+$/, "");

  // Direct dialog / module open commands
  if (/^(?:please\s+)?(?:upload|import)\s+(?:my\s+|a\s+|an\s+existing\s+)?resume$/.test(s)) {
    return {
      intent: "action",
      action: "open_resume_upload",
      parameters: {},
      requiresConfirmation: false,
      spokenResponse: "Opening the resume upload interface now.",
    };
  }
  if (/^(?:please\s+)?(?:create|make|build|start)\s+(?:a\s+)?new\s+resume$/.test(s)) {
    return {
      intent: "action",
      action: "open_resume_create",
      parameters: {},
      requiresConfirmation: false,
      spokenResponse: "Opening the new resume builder now.",
    };
  }
  if (/^(?:please\s+)?(?:open|show|go to|view)\s+(?:my\s+)?resume(?:\s+builder)?$/.test(s)) {
    return {
      intent: "action",
      action: "navigate_resume",
      parameters: {},
      requiresConfirmation: false,
      spokenResponse: "Opening your resume now.",
    };
  }
  if (/^(?:please\s+)?(?:analyze|analyse|review|check)\s+(?:my\s+)?resume$/.test(s)) {
    return {
      intent: "action",
      action: "analyze_resume",
      parameters: {},
      requiresConfirmation: false,
      spokenResponse: "Running an analysis on your saved resume.",
    };
  }
  if (/^(?:please\s+)?(?:check|show|open|view)\s+(?:my\s+)?skill\s+gaps?$/.test(s)) {
    return {
      intent: "action",
      action: "open_skill_gaps",
      parameters: {},
      requiresConfirmation: false,
      spokenResponse: "Opening skill gap analysis.",
    };
  }
  if (/^(?:please\s+)?(?:open|show|go to|view)\s+(?:my\s+)?portfolio$/.test(s)) {
    return {
      intent: "action",
      action: "navigate_portfolio",
      parameters: {},
      requiresConfirmation: false,
      spokenResponse: "Opening your portfolio builder.",
    };
  }
  if (/^(?:please\s+)?(?:open|show|go to)\s+(?:my\s+)?learning(?:\s+hub)?$/.test(s)) {
    return {
      intent: "action",
      action: "navigate_learning",
      parameters: {},
      requiresConfirmation: false,
      spokenResponse: "Opening your Learning Hub.",
    };
  }
  if (/^(?:please\s+)?(?:open|show|go to)\s+(?:my\s+)?projects?$/.test(s)) {
    return {
      intent: "action",
      action: "navigate_projects",
      parameters: {},
      requiresConfirmation: false,
      spokenResponse: "Opening your Projects workspace.",
    };
  }
  if (/^(?:please\s+)?(?:open|show|go to)\s+(?:the\s+|my\s+)?dashboard$|^go\s+home$/.test(s)) {
    return {
      intent: "action",
      action: "navigate_dashboard",
      parameters: {},
      requiresConfirmation: false,
      spokenResponse: "Opening your dashboard.",
    };
  }
  if (/^(?:please\s+)?(?:open|show|go to)\s+(?:my\s+)?profile$/.test(s)) {
    return {
      intent: "action",
      action: "navigate_profile",
      parameters: {},
      requiresConfirmation: false,
      spokenResponse: "Opening your profile.",
    };
  }
  if (/^(?:please\s+)?(?:open|show|go to)\s+(?:my\s+)?settings$/.test(s)) {
    return {
      intent: "action",
      action: "navigate_settings",
      parameters: {},
      requiresConfirmation: false,
      spokenResponse: "Opening your settings.",
    };
  }
  if (/^(?:please\s+)?(?:open|show|go to)\s+(?:my\s+)?productivity$/.test(s)) {
    return {
      intent: "action",
      action: "navigate_productivity",
      parameters: {},
      requiresConfirmation: false,
      spokenResponse: "Opening your Productivity workspace.",
    };
  }
  if (/^(?:please\s+)?(?:start|begin)\s+(?:a\s+)?focus\s+session$/.test(s)) {
    return {
      intent: "action",
      action: "start_focus_session",
      parameters: {},
      requiresConfirmation: false,
      spokenResponse: "Starting your focus session.",
    };
  }
  if (/^(?:what|show)(?:'s| are)?\s+(?:my\s+)?pending\s+tasks$/.test(s)) {
    return {
      intent: "action",
      action: "get_pending_tasks",
      parameters: {},
      requiresConfirmation: false,
      spokenResponse: "Checking your pending tasks.",
    };
  }
  if (/^(?:what|show)(?:'s| are)?\s+(?:my\s+)?upcoming\s+deadlines$/.test(s)) {
    return {
      intent: "action",
      action: "get_upcoming_deadlines",
      parameters: {},
      requiresConfirmation: false,
      spokenResponse: "Checking your upcoming deadlines.",
    };
  }
  if (/^(?:retrieve|read|show|tell me)\s+(?:my\s+)?(?:student\s+)?profile(?:\s+details)?$/.test(s)) {
    return {
      intent: "action",
      action: "get_profile",
      parameters: {},
      requiresConfirmation: false,
      spokenResponse: "Checking your profile details.",
    };
  }

  return null;
}
