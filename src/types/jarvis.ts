export type JarvisState =
  | "INITIALIZING"
  | "PERMISSION_REQUIRED"
  | "STANDBY"
  | "WAKE_WORD_DETECTED"
  | "COMMAND_LISTENING"
  | "PROCESSING"
  | "COLLECTING_INFORMATION"
  | "WAITING_FOR_CONFIRMATION"
  | "EXECUTING_ACTION"
  | "VERIFYING_ACTION"
  | "SPEAKING"
  | "RECOVERING"
  | "ERROR"
  | "DISABLED";

export type JarvisMode = "authenticated" | "auth_onboarding";

export const JARVIS_ACTION_NAMES = [
  // Phase 1 core
  "navigate_dashboard",
  "navigate_profile",
  "navigate_settings",
  "get_profile",
  "update_profile",
  "create_task",
  // Phase 2 navigation & direct dialogs
  "navigate_resume",
  "open_resume_upload",
  "open_resume_create",
  "open_resume_analyzer",
  "open_skill_gaps",
  "navigate_learning",
  "navigate_projects",
  "navigate_portfolio",
  "navigate_productivity",
  // Phase 2 Resume & Career
  "analyze_resume",
  "analyze_skill_gaps",
  // Phase 2 Learning Hub
  "get_learning_progress",
  "recommend_next_learning",
  "add_learning_resource",
  // Phase 2 Projects, GitHub & Portfolio
  "create_project",
  "list_github_repos",
  "analyze_github_repo",
  "update_portfolio",
  // Phase 2 Productivity
  "get_pending_tasks",
  "get_upcoming_deadlines",
  "start_focus_session",
  "get_productivity_progress",
  // Phase 3 Scholarships, Opportunities, Research & Higher Education
  "navigate_scholarships",
  "get_eligible_scholarships",
  "navigate_opportunities",
  "find_matching_opportunities",
  "navigate_research",
  "search_research_papers",
  "open_higher_education",
  "get_higher_ed_deadlines",
] as const;

export type JarvisActionName = (typeof JARVIS_ACTION_NAMES)[number];

export interface JarvisActionResult {
  success: boolean;
  action: JarvisActionName;
  spokenSummary: string;
  verified: boolean;
  data?: Record<string, unknown>;
  navigateTo?: string;
  error?: string;
}

export interface JarvisDecision {
  intent: "action" | "follow_up" | "confirm" | "reply" | "unsupported";
  action?: JarvisActionName;
  parameters?: Record<string, unknown>;
  requiresConfirmation?: boolean;
  confirmationPrompt?: string;
  spokenResponse: string;
  followUpQuestion?: string;
}

export interface JarvisPendingAction {
  action: JarvisActionName;
  parameters: Record<string, unknown>;
  summary: string;
  requestId: string;
}
