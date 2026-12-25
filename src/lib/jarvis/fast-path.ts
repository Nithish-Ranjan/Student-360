import type { JarvisDecision } from "@/types/jarvis";

/**
 * Deterministic zero-token router for unmistakable JARVIS commands.
 * Strips optional wake-phrase prefixes ("Hey JARVIS, ...") and polite fillers
 * so natural wording variations execute locally with 0 Gemini calls.
 */
function normalizeUtterance(raw: string): string {
  let s = raw.trim().toLowerCase().replace(/[.!?]+$/g, "");
  // Strip leading wake phrase if still present (e.g. manual tap-to-speak)
  s = s.replace(/^(?:(?:hey|hi|ok|okay|yo|hello)\s+)?jarv(?:is|es|us|s)[,:\s]+/i, "");
  // Normalize hyphenated skill-gap phrases
  s = s.replace(/\bskill-gaps?\b/g, "skill gap");
  // Strip polite prefixes
  s = s.replace(/^(?:please\s+|can you\s+|could you\s+|would you\s+|i want to\s+|i'd like to\s+|let me\s+)/i, "");
  return s.replace(/\s+/g, " ").trim();
}

export function matchFastPathCommand(rawUtterance: string): JarvisDecision | null {
  const s = normalizeUtterance(rawUtterance);
  const rawStripped = rawUtterance
    .trim()
    .replace(/^(?:(?:hey|hi|ok|okay|yo|hello)\s+)?jarv(?:is|es|us|s)[,:\s]+/i, "")
    .replace(/^(?:please\s+|can you\s+|could you\s+|would you\s+|i want to\s+|i'd like to\s+)/i, "")
    .replace(/[.!?]+$/g, "")
    .trim();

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

  // Resume upload variations
  if (
    /^(?:upload|import)\s+(?:my\s+|a\s+|an\s+existing\s+|the\s+)?resume(?:\s+file|\s+document)?$/.test(s) ||
    /^(?:open|show|go to|take me to|launch)\s+(?:the\s+|my\s+)?resume\s+(?:upload|uploader|import|importer)$/.test(s)
  ) {
    return {
      intent: "action",
      action: "open_resume_upload",
      parameters: {},
      requiresConfirmation: false,
      spokenResponse: "Opening the resume upload interface now.",
    };
  }

  // Resume create variations
  if (
    /^(?:create|make|build|start)\s+(?:a\s+|my\s+)?(?:new\s+)?resume$/.test(s) ||
    /^(?:open|go to|take me to)\s+(?:the\s+|my\s+)?new\s+resume(?:\s+builder)?$/.test(s)
  ) {
    return {
      intent: "action",
      action: "open_resume_create",
      parameters: {},
      requiresConfirmation: false,
      spokenResponse: "Opening the new resume builder now.",
    };
  }

  // Resume analyzer variations
  if (
    /^(?:analyze|analyse|review|check|audit|score)\s+(?:my\s+)?resume(?:\s+score|\s+quality)?$/.test(s) ||
    /^(?:open|show|go to|take me to|run)\s+(?:the\s+|my\s+)?(?:ai\s+)?resume\s+(?:analyzer|analyser|analysis)$/.test(s)
  ) {
    return {
      intent: "action",
      action: "analyze_resume",
      parameters: {},
      requiresConfirmation: false,
      spokenResponse: "Running an analysis on your saved resume.",
    };
  }

  // Skill gap variations (handles both "skill gap" and "skill-gap")
  if (
    /^(?:check|show|open|view|go to|take me to|switch to)\s+(?:the\s+|my\s+)?skill\s+gaps?(?:\s+analysis|\s+analyzer|\s+tab)?$/.test(s)
  ) {
    return {
      intent: "action",
      action: "open_skill_gaps",
      parameters: {},
      requiresConfirmation: false,
      spokenResponse: "Opening skill gap analysis.",
    };
  }

  // Open resume workspace variations
  if (/^(?:open|show|go to|view|take me to|switch to)\s+(?:the\s+|my\s+)?resume(?:\s+builder|\s+workspace|\s+and\s+career)?$/.test(s)) {
    return {
      intent: "action",
      action: "navigate_resume",
      parameters: {},
      requiresConfirmation: false,
      spokenResponse: "Opening your resume now.",
    };
  }

  // Portfolio variations
  if (/^(?:open|show|go to|view|take me to|switch to)\s+(?:the\s+|my\s+)?portfolio(?:\s+builder|\s+page)?$/.test(s)) {
    return {
      intent: "action",
      action: "navigate_portfolio",
      parameters: {},
      requiresConfirmation: false,
      spokenResponse: "Opening your portfolio builder.",
    };
  }

  // Learning Hub variations
  if (/^(?:open|show|go to|take me to|switch to)\s+(?:the\s+|my\s+)?learning(?:\s+hub|\s+workspace)?$/.test(s)) {
    return {
      intent: "action",
      action: "navigate_learning",
      parameters: {},
      requiresConfirmation: false,
      spokenResponse: "Opening your Learning Hub.",
    };
  }
  if (/^(?:show|check|get|what(?:'s| is))\s+(?:my\s+)?learning\s+progress$/.test(s)) {
    return {
      intent: "action",
      action: "get_learning_progress",
      parameters: {},
      requiresConfirmation: false,
      spokenResponse: "Checking your learning progress.",
    };
  }

  // Projects & GitHub variations
  if (/^(?:open|show|go to|take me to|switch to)\s+(?:the\s+|my\s+)?projects?(?:\s+workspace)?$/.test(s)) {
    return {
      intent: "action",
      action: "navigate_projects",
      parameters: {},
      requiresConfirmation: false,
      spokenResponse: "Opening your Projects workspace.",
    };
  }
  if (/^(?:show|list|get|open|view)\s+(?:my\s+)?github\s+repos(?:itories)?$/.test(s)) {
    return {
      intent: "action",
      action: "list_github_repos",
      parameters: {},
      requiresConfirmation: false,
      spokenResponse: "Checking your GitHub repositories.",
    };
  }

  // Core navigation variations
  if (/^(?:open|show|go to|take me to|switch to)\s+(?:the\s+|my\s+)?dashboard$|^go\s+home$|^home$/.test(s)) {
    return {
      intent: "action",
      action: "navigate_dashboard",
      parameters: {},
      requiresConfirmation: false,
      spokenResponse: "Opening your dashboard.",
    };
  }
  if (/^(?:open|show|go to|take me to|switch to)\s+(?:the\s+|my\s+)?profile$/.test(s)) {
    return {
      intent: "action",
      action: "navigate_profile",
      parameters: {},
      requiresConfirmation: false,
      spokenResponse: "Opening your profile.",
    };
  }
  if (/^(?:open|show|go to|take me to|switch to)\s+(?:the\s+|my\s+)?settings$/.test(s)) {
    return {
      intent: "action",
      action: "navigate_settings",
      parameters: {},
      requiresConfirmation: false,
      spokenResponse: "Opening your settings.",
    };
  }
  if (/^(?:open|show|go to|take me to|switch to)\s+(?:the\s+|my\s+)?productivity(?:\s+workspace)?$/.test(s)) {
    return {
      intent: "action",
      action: "navigate_productivity",
      parameters: {},
      requiresConfirmation: false,
      spokenResponse: "Opening your Productivity workspace.",
    };
  }

  // Productivity & reads
  if (/^(?:start|begin)\s+(?:a\s+)?focus\s+session$/.test(s)) {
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

  // --- Phase 3 deterministic zero-token commands ---
  if (
    /^(?:show|check|find|list)\s+(?:the\s+)?scholarships?\s+(?:i(?:'m| am)\s+)?eligible\s+for$/.test(s) ||
    /^(?:check|show)\s+(?:my\s+)?scholarship\s+eligibility$/.test(s)
  ) {
    return {
      intent: "action",
      action: "get_eligible_scholarships",
      parameters: {},
      requiresConfirmation: false,
      spokenResponse: "Checking scholarships against your verified profile.",
    };
  }
  if (
    /^(?:find|show|open|go to|take me to|track|view)\s+(?:my\s+|the\s+)?scholarships?(?:\s+application|\s+schemes?|\s+tracker)?$/.test(s) ||
    /^find\s+scholarships?\s+for\s+me$/.test(s)
  ) {
    return {
      intent: "action",
      action: "navigate_scholarships",
      parameters: {},
      requiresConfirmation: false,
      spokenResponse: "Opening Scholarships and Government Schemes.",
    };
  }
  if (/^(?:open|show|go to|take me to)\s+(?:my\s+)?saved\s+opportunities$/.test(s)) {
    return {
      intent: "action",
      action: "find_matching_opportunities",
      parameters: { tab: "saved" },
      requiresConfirmation: false,
      spokenResponse: "Opening your saved opportunities.",
    };
  }
  if (/^(?:find|show)\s+(?:upcoming\s+)?hackathons?$/.test(s)) {
    return {
      intent: "action",
      action: "find_matching_opportunities",
      parameters: { opportunity_type: "hackathon" },
      requiresConfirmation: false,
      spokenResponse: "Opening hackathon listings.",
    };
  }
  if (/^(?:find|show)\s+internships?(?:\s+matching\s+my\s+skills)?$/.test(s)) {
    return {
      intent: "action",
      action: "find_matching_opportunities",
      parameters: { opportunity_type: "internship" },
      requiresConfirmation: false,
      spokenResponse: "Opening internship listings.",
    };
  }
  if (/^(?:open|show|go to|take me to|switch to)\s+(?:the\s+|my\s+)?opportunities$/.test(s)) {
    return {
      intent: "action",
      action: "navigate_opportunities",
      parameters: {},
      requiresConfirmation: false,
      spokenResponse: "Opening Opportunities.",
    };
  }
  const researchMatch = rawStripped.match(
    /^(?:find|search(?:\s+for)?)\s+(?:research\s+)?papers?\s+(?:about|on|for)\s+(.+)$/i
  );
  if (researchMatch && researchMatch[1] && researchMatch[1].trim().length >= 2) {
    const topic = researchMatch[1].trim().slice(0, 120);
    return {
      intent: "action",
      action: "search_research_papers",
      parameters: { query: topic },
      requiresConfirmation: false,
      spokenResponse: `Searching scholarly papers about ${topic}.`,
    };
  }
  if (/^(?:open|show|go to|take me to|switch to)\s+(?:the\s+|my\s+)?research(?:\s+workspace|\s+and\s+innovation)?$/.test(s)) {
    return {
      intent: "action",
      action: "navigate_research",
      parameters: {},
      requiresConfirmation: false,
      spokenResponse: "Opening your Research workspace.",
    };
  }
  if (/^(?:show|check|what(?:'s| are))\s+(?:my\s+)?(?:university|higher\s+education|higher\s+ed)\s+(?:application\s+)?deadlines?$/.test(s)) {
    return {
      intent: "action",
      action: "get_higher_ed_deadlines",
      parameters: {},
      requiresConfirmation: false,
      spokenResponse: "Checking your Higher Education eligibility and deadlines.",
    };
  }
  if (/^(?:open|show|go to|take me to|switch to)\s+(?:the\s+|my\s+)?higher\s+(?:education|ed)$/.test(s)) {
    return {
      intent: "action",
      action: "open_higher_education",
      parameters: {},
      requiresConfirmation: false,
      spokenResponse: "Checking your final-year eligibility for Higher Education.",
    };
  }

  // Simple deterministic task creation without ambiguity (preserves original casing; confirmation still required!)
  const taskMatch = rawStripped.match(/^(?:create|add)\s+(?:a\s+)?task\s+(?:to|called|titled|:)\s+(.+)$/i);
  if (taskMatch && taskMatch[1] && taskMatch[1].trim().length >= 3) {
    const title = taskMatch[1].trim().slice(0, 180);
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
  if (/^(?:create|add)\s+(?:a\s+)?task$/.test(s)) {
    return {
      intent: "follow_up",
      spokenResponse: "Certainly. What would you like to call this task?",
      followUpQuestion: "What should the task title be?",
    };
  }
  if (/^(?:create|add)\s+(?:a\s+)?(?:new\s+)?project$/.test(s)) {
    return {
      intent: "follow_up",
      spokenResponse: "Certainly. What would you like to name the project?",
      followUpQuestion: "What should the project title be?",
    };
  }

  return null;
}
