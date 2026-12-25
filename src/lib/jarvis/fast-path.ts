import type { JarvisDecision } from "@/types/jarvis";

/**
 * Deterministic zero-token router for unmistakable JARVIS commands.
 * Keeps simple navigation, dialog opening, reads, greetings, and simple task creation
 * completely local (0 Gemini API calls, instant response, works even when Gemini is down!).
 */
export function matchFastPathCommand(rawUtterance: string): JarvisDecision | null {
  const s = rawUtterance.trim().toLowerCase().replace(/[.!?]+$/, "");

  // Greetings & help (0 Gemini tokens)
  if (/^(?:hello|hi|hey|good morning|good afternoon|good evening)$/.test(s)) {
    return {
      intent: "reply",
      spokenResponse: "Good day. How may I assist you with STUDENT 360?",
    };
  }
  if (/^(?:what can you do|help|commands)$/.test(s)) {
    return {
      intent: "reply",
      spokenResponse:
        "I can open any workspace, upload or analyze your resume, check skill gaps, retrieve your profile, list GitHub repositories, manage tasks and deadlines, and start a focus session.",
    };
  }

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
  if (/^(?:please\s+)?(?:show|check)\s+(?:my\s+)?learning\s+progress$/.test(s)) {
    return {
      intent: "action",
      action: "get_learning_progress",
      parameters: {},
      requiresConfirmation: false,
      spokenResponse: "Checking your learning progress.",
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
  if (/^(?:please\s+)?(?:show|list|get)\s+(?:my\s+)?github\s+repos(?:itories)?$/.test(s)) {
    return {
      intent: "action",
      action: "list_github_repos",
      parameters: {},
      requiresConfirmation: false,
      spokenResponse: "Checking your GitHub repositories.",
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
  if (/^(?:show|check|what(?:'s| is))\s+(?:my\s+)?productivity\s+progress$/.test(s)) {
    return {
      intent: "action",
      action: "get_productivity_progress",
      parameters: {},
      requiresConfirmation: false,
      spokenResponse: "Checking your productivity progress.",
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

  // Simple deterministic task creation without ambiguity (confirmation still required!)
  const taskMatch = rawUtterance
    .trim()
    .match(/^(?:please\s+)?(?:create|add)\s+(?:a\s+)?task\s+(?:to|called|titled|:)\s+(.+)$/i);
  if (taskMatch && taskMatch[1] && taskMatch[1].trim().length >= 3) {
    const title = taskMatch[1].trim().replace(/[.!?]+$/, "").slice(0, 180);
    // Defer to Gemini only if a relative date needs parsing
    if (!/\b(tomorrow|today|monday|tuesday|wednesday|thursday|friday|saturday|sunday|next week)\b/i.test(title)) {
      return {
        intent: "action",
        action: "create_task",
        parameters: { title },
        requiresConfirmation: true,
        confirmationPrompt: `Shall I save the task "${title}"?`,
        spokenResponse: `Shall I save the task "${title}"?`,
      };
    }
  }

  // Missing-title follow-up handled locally (0 tokens)
  if (/^(?:please\s+)?(?:create|add)\s+(?:a\s+)?task$/.test(s)) {
    return {
      intent: "follow_up",
      spokenResponse: "Certainly. What would you like to call this task?",
      followUpQuestion: "What should the task title be?",
    };
  }
  if (/^(?:please\s+)?(?:create|add)\s+(?:a\s+)?(?:new\s+)?project$/.test(s)) {
    return {
      intent: "follow_up",
      spokenResponse: "Certainly. What would you like to name the project?",
      followUpQuestion: "What should the project title be?",
    };
  }

  return null;
}
