import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { selectJarvisMaleVoice, type VoiceLike } from "../src/lib/jarvis/voice.ts";
import {
  formatProfileDatabaseError,
  verifyProfileFieldsMatch,
} from "../src/lib/security/profile.ts";
import {
  profileUpdateSchema,
  taskCreateSchema,
} from "../src/features/profile/validation.ts";

describe("JARVIS male voice selection", () => {
  it("prefers British English male voice over female British and US voices", () => {
    const voices: VoiceLike[] = [
      { name: "Microsoft Hazel - English (United Kingdom)", lang: "en-GB", voiceURI: "hazel" },
      { name: "Microsoft Sonia Online (Natural) - English (United Kingdom)", lang: "en-GB", voiceURI: "sonia" },
      { name: "Microsoft Zira - English (United States)", lang: "en-US", voiceURI: "zira" },
      { name: "Microsoft Prabhat Online (Natural) - English (India)", lang: "en-IN", voiceURI: "prabhat" },
      { name: "Microsoft Ryan Online (Natural) - English (United Kingdom)", lang: "en-GB", voiceURI: "ryan" },
    ];
    const selected = selectJarvisMaleVoice(voices);
    assert.equal(selected.voiceURI, "ryan");
    assert.equal(selected.tier, "en-gb-male");
    assert.equal(selected.isConfirmedMale, true);
  });

  it("falls back to Indian English male voice when British male is unavailable", () => {
    const voices: VoiceLike[] = [
      { name: "Microsoft Hazel - English (United Kingdom)", lang: "en-GB", voiceURI: "hazel" },
      { name: "Microsoft Neerja Online (Natural) - English (India)", lang: "en-IN", voiceURI: "neerja" },
      { name: "Microsoft Prabhat Online (Natural) - English (India)", lang: "en-IN", voiceURI: "prabhat" },
      { name: "Microsoft David - English (United States)", lang: "en-US", voiceURI: "david" },
    ];
    const selected = selectJarvisMaleVoice(voices);
    assert.equal(selected.voiceURI, "prabhat");
    assert.equal(selected.tier, "en-in-male");
    assert.equal(selected.isConfirmedMale, true);
  });

  it("never locks a female fallback voice when a male voice becomes available later", () => {
    const voices: VoiceLike[] = [
      { name: "Microsoft Zira - English (United States)", lang: "en-US", voiceURI: "zira" },
      { name: "Google UK English Male", lang: "en-GB", voiceURI: "google-uk-male" },
    ];
    const selected = selectJarvisMaleVoice(voices, "zira");
    assert.equal(selected.voiceURI, "google-uk-male");
    assert.equal(selected.isConfirmedMale, true);
  });

  it("reuses a locked confirmed male voice consistently", () => {
    const voices: VoiceLike[] = [
      { name: "Microsoft George - English (United Kingdom)", lang: "en-GB", voiceURI: "george" },
      { name: "Microsoft Ryan Online (Natural) - English (United Kingdom)", lang: "en-GB", voiceURI: "ryan" },
    ];
    const selected = selectJarvisMaleVoice(voices, "george");
    assert.equal(selected.voiceURI, "george");
    assert.equal(selected.isConfirmedMale, true);
  });

  it("reports isConfirmedMale=false honestly when only female voices exist", () => {
    const voices: VoiceLike[] = [
      { name: "Microsoft Hazel - English (United Kingdom)", lang: "en-GB", voiceURI: "hazel" },
      { name: "Microsoft Zira - English (United States)", lang: "en-US", voiceURI: "zira" },
    ];
    const selected = selectJarvisMaleVoice(voices);
    assert.equal(selected.isConfirmedMale, false);
    assert.equal(selected.tier, "fallback");
  });
});

describe("Profile persistence helpers & regressions", () => {
  it("allows null or empty string for optional numeric profile fields instead of coercing to 0", () => {
    const res = profileUpdateSchema.safeParse({
      course_duration_years: null,
      current_academic_year: "",
      expected_graduation_year: null,
    });
    assert.equal(res.success, true);
    if (res.success) {
      assert.equal(res.data.course_duration_years, null);
      assert.equal(res.data.current_academic_year, null);
      assert.equal(res.data.expected_graduation_year, null);
    }
  });

  it("accepts empty string due_date in task creation and normalizes to null", () => {
    const res = taskCreateSchema.safeParse({
      title: "Review lecture notes",
      due_date: "",
    });
    assert.equal(res.success, true);
    if (res.success) {
      assert.equal(res.data.due_date, null);
    }
  });

  it("verifies persisted profile fields including arrays", () => {
    const mismatches = verifyProfileFieldsMatch(
      { college_name: "IIT Bombay", skills: ["Python", "SQL"], current_academic_year: 3 },
      { college_name: "IIT Bombay", skills: ["Python", "SQL"], current_academic_year: 3, extra: "ignored" }
    );
    assert.deepEqual(mismatches, []);

    const bad = verifyProfileFieldsMatch(
      { skills: ["Python", "Rust"] },
      { skills: ["Python"] }
    );
    assert.deepEqual(bad, ["skills"]);
  });

  it("formats constraint errors clearly without leaking internals", () => {
    const msg = formatProfileDatabaseError({
      code: "23514",
      message: 'new row violates check constraint "valid_academic_year_within_duration"',
    });
    assert.equal(msg, "Current academic year cannot exceed your course duration.");
  });
});
