import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { formatDeadlineUrgency } from "../src/utils/deadline.ts";

describe("UI Craft: Honest Deadline Urgency Formatting", () => {
  const ref = "2026-12-26";

  it("formats past, today, tomorrow, soon, and future dates strictly from real dates", () => {
    assert.deepEqual(formatDeadlineUrgency("2026-12-23", ref), {
      text: "Deadline passed (3 days ago)",
      tone: "danger",
      daysRemaining: -3,
    });
    assert.deepEqual(formatDeadlineUrgency("2026-12-25", ref), {
      text: "Deadline passed yesterday",
      tone: "danger",
      daysRemaining: -1,
    });
    assert.deepEqual(formatDeadlineUrgency("2026-12-26", ref), {
      text: "Due today",
      tone: "warning",
      daysRemaining: 0,
    });
    assert.deepEqual(formatDeadlineUrgency("2026-12-27", ref), {
      text: "Closes tomorrow",
      tone: "warning",
      daysRemaining: 1,
    });
    assert.deepEqual(formatDeadlineUrgency("2026-12-29", ref), {
      text: "Deadline in 3 days",
      tone: "warning",
      daysRemaining: 3,
    });
    assert.deepEqual(formatDeadlineUrgency("2027-01-10", ref), {
      text: "Due in 15 days (2027-01-10)",
      tone: "neutral",
      daysRemaining: 15,
    });
  });

  it("returns null for missing or invalid dates (never invents urgency)", () => {
    assert.equal(formatDeadlineUrgency(null, ref), null);
    assert.equal(formatDeadlineUrgency("", ref), null);
    assert.equal(formatDeadlineUrgency("not-a-date", ref), null);
  });
});
