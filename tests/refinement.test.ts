import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { detectWakeWord } from "../src/lib/jarvis/wake-word.ts";

describe("JARVIS wake-word detection", () => {
  it("detects 'Hey JARVIS' standalone and extracts inline trailing commands", () => {
    const standalone = detectWakeWord("Hey Jarvis");
    assert.equal(standalone.detected, true);
    assert.equal(standalone.trailingCommand, "");

    const withCmd = detectWakeWord("Hey JARVIS, open my resume please");
    assert.equal(withCmd.detected, true);
    assert.equal(withCmd.trailingCommand, "open my resume please");

    const variant = detectWakeWord("hi jarvis show my upcoming deadlines");
    assert.equal(variant.detected, true);
    assert.equal(variant.trailingCommand, "show my upcoming deadlines");
  });

  it("ignores unrelated speech that does not contain the wake phrase", () => {
    assert.equal(detectWakeWord("open my dashboard").detected, false);
    assert.equal(detectWakeWord("jar of cookies").detected, false);
    assert.equal(detectWakeWord("").detected, false);
  });
});
