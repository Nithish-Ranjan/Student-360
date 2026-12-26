/**
 * Honest human-readable deadline urgency formatter.
 * Calculates strictly from real ISO dates — NEVER invents artificial urgency.
 */
export interface DeadlineUrgency {
  text: string;
  tone: "danger" | "warning" | "neutral";
  daysRemaining: number;
}

export function formatDeadlineUrgency(
  dueDateIso: string | null | undefined,
  referenceDateIso?: string
): DeadlineUrgency | null {
  if (!dueDateIso) return null;
  const dueClean = dueDateIso.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dueClean)) return null;

  const refClean = (referenceDateIso ?? new Date().toISOString()).slice(0, 10);
  const dueMs = Date.parse(`${dueClean}T00:00:00Z`);
  const refMs = Date.parse(`${refClean}T00:00:00Z`);
  if (Number.isNaN(dueMs) || Number.isNaN(refMs)) return null;

  const diffDays = Math.round((dueMs - refMs) / (1000 * 60 * 60 * 24));

  if (diffDays < -1) {
    return {
      text: `Deadline passed (${Math.abs(diffDays)} days ago)`,
      tone: "danger",
      daysRemaining: diffDays,
    };
  }
  if (diffDays === -1) {
    return {
      text: "Deadline passed yesterday",
      tone: "danger",
      daysRemaining: diffDays,
    };
  }
  if (diffDays === 0) {
    return {
      text: "Due today",
      tone: "warning",
      daysRemaining: 0,
    };
  }
  if (diffDays === 1) {
    return {
      text: "Closes tomorrow",
      tone: "warning",
      daysRemaining: 1,
    };
  }
  if (diffDays <= 5) {
    return {
      text: `Deadline in ${diffDays} days`,
      tone: "warning",
      daysRemaining: diffDays,
    };
  }
  return {
    text: `Due in ${diffDays} days (${dueClean})`,
    tone: "neutral",
    daysRemaining: diffDays,
  };
}
