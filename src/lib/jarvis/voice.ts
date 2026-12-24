export interface VoiceLike {
  name: string;
  lang: string;
  voiceURI: string;
  default?: boolean;
  localService?: boolean;
}

export interface SelectedVoiceInfo<TVoice extends VoiceLike = VoiceLike> {
  voice: TVoice | null;
  voiceURI: string | null;
  name: string | null;
  lang: string;
  tier: "en-gb-male" | "en-in-male" | "en-other-male" | "fallback" | "none";
  isConfirmedMale: boolean;
}

export const JARVIS_VOICE_STORAGE_KEY = "student360_jarvis_voice_uri";

/**
 * Known female voice identifiers across Windows (Microsoft), Chrome (Google),
 * macOS/iOS (Apple), and Android/Linux speech synthesizers.
 * Used to avoid accidentally selecting a female voice when picking a male fallback.
 */
const FEMALE_VOICE_PATTERNS = [
  /\bfemale\b/i,
  /\bhazel\b/i,
  /\bsonia\b/i,
  /\blibby\b/i,
  /\bmia\b/i,
  /\bmaisie\b/i,
  /\bbella\b/i,
  /\bhollie\b/i,
  /\babby\b/i,
  /\bsusan\b/i,
  /\bstephanie\b/i,
  /\bmartha\b/i,
  /\bkate\b/i,
  /\bserena\b/i,
  /\bfiona\b/i,
  /\bcatherine\b/i,
  /\bzira\b/i,
  /\bjenny\b/i,
  /\baria\b/i,
  /\bmichelle\b/i,
  /\bsara\b/i,
  /\bana\b/i,
  /\bheera\b/i,
  /\bneerja\b/i,
  /\bveena\b/i,
  /\bkavya\b/i,
  /\bsamantha\b/i,
  /\bvictoria\b/i,
  /\bkaren\b/i,
  /\bmoira\b/i,
  /\btessa\b/i,
  /\ballison\b/i,
  /\bava\b/i,
  /\bemma\b/i,
  /\bnatasha\b/i,
  /\bclara\b/i,
  /\bemily\b/i,
  /\bsusan\b/i,
];

/**
 * Ordered preference of natural/calm male British English (en-GB) voices.
 */
const BRITISH_MALE_PRIORITY = [
  "microsoft ryan online (natural)",
  "google uk english male",
  "microsoft thomas online (natural)",
  "microsoft oliver online (natural)",
  "daniel",
  "arthur",
  "microsoft arthur",
  "oliver",
  "microsoft alfie online (natural)",
  "microsoft elliot online (natural)",
  "microsoft ethan online (natural)",
  "microsoft noah online (natural)",
  "microsoft george",
  "george",
  "malcolm",
  "jamie",
  "alfie",
  "ryan",
  "thomas",
];

/**
 * Ordered preference of natural/calm male Indian English (en-IN) voices.
 */
const INDIAN_MALE_PRIORITY = [
  "microsoft prabhat online (natural)",
  "prabhat",
  "rishi",
  "microsoft ravi",
  "ravi",
  "google indian english male",
  "arjun",
  "dev",
];

/**
 * Ordered preference of other English male voices (last male resort before fallback).
 */
const OTHER_ENGLISH_MALE_PRIORITY = [
  "microsoft brian online (natural)",
  "microsoft andrew online (natural)",
  "microsoft guy online (natural)",
  "microsoft christopher online (natural)",
  "microsoft eric online (natural)",
  "microsoft steffan online (natural)",
  "microsoft connor online (natural)",
  "microsoft william online (natural)",
  "microsoft liam online (natural)",
  "microsoft david",
  "microsoft mark",
  "alex",
  "fred",
  "gordon",
  "aaron",
  "james",
  "lee",
  "tom",
  "martin",
];

function normalizeLang(lang: string): string {
  return lang.replaceAll("_", "-").trim().toLowerCase();
}

function isKnownFemale(name: string): boolean {
  return FEMALE_VOICE_PATTERNS.some((pattern) => pattern.test(name));
}

function isExplicitlyMale(name: string): boolean {
  return /\bmale\b/i.test(name) && !/\bfemale\b/i.test(name);
}

function findByPriorityList<TVoice extends VoiceLike>(
  voices: TVoice[],
  priorityList: string[],
  langPredicate: (lang: string) => boolean
): TVoice | null {
  for (const preferred of priorityList) {
    const match = voices.find((v) => {
      const lang = normalizeLang(v.lang);
      const name = v.name.toLowerCase();
      return langPredicate(lang) && !isKnownFemale(v.name) && name.includes(preferred);
    });
    if (match) return match;
  }
  return null;
}

/**
 * Deterministically selects a calm, mature, male-sounding English voice for JARVIS.
 * Preference order:
 *   1. Previously locked voiceURI (if still present in the browser voice list)
 *   2. British English (en-GB) male voices
 *   3. Indian English (en-IN) male voices
 *   4. Other English (en-*) male voices
 *   5. Honest non-confirmed fallback (en-GB -> en-IN -> en-*)
 *
 * Never relies on pitch-shifting a female voice to simulate a male voice.
 */
export function selectJarvisMaleVoice<TVoice extends VoiceLike>(
  voices: TVoice[],
  preferredVoiceURI?: string | null
): SelectedVoiceInfo<TVoice> {
  if (!voices || voices.length === 0) {
    return {
      voice: null,
      voiceURI: null,
      name: null,
      lang: "en-GB",
      tier: "none",
      isConfirmedMale: false,
    };
  }

  // Classify helper so locked voice keeps accurate tier/male metadata
  const classify = (voice: TVoice): SelectedVoiceInfo<TVoice> => {
    const lang = normalizeLang(voice.lang);
    const name = voice.name.toLowerCase();
    const isFemale = isKnownFemale(voice.name);

    if (
      lang.startsWith("en-gb") &&
      !isFemale &&
      (BRITISH_MALE_PRIORITY.some((p) => name.includes(p)) || isExplicitlyMale(voice.name))
    ) {
      return {
        voice,
        voiceURI: voice.voiceURI,
        name: voice.name,
        lang: voice.lang,
        tier: "en-gb-male",
        isConfirmedMale: true,
      };
    }

    if (
      lang.startsWith("en-in") &&
      !isFemale &&
      (INDIAN_MALE_PRIORITY.some((p) => name.includes(p)) || isExplicitlyMale(voice.name))
    ) {
      return {
        voice,
        voiceURI: voice.voiceURI,
        name: voice.name,
        lang: voice.lang,
        tier: "en-in-male",
        isConfirmedMale: true,
      };
    }

    if (
      lang.startsWith("en") &&
      !isFemale &&
      (OTHER_ENGLISH_MALE_PRIORITY.some((p) => name.includes(p)) || isExplicitlyMale(voice.name))
    ) {
      return {
        voice,
        voiceURI: voice.voiceURI,
        name: voice.name,
        lang: voice.lang,
        tier: "en-other-male",
        isConfirmedMale: true,
      };
    }

    return {
      voice,
      voiceURI: voice.voiceURI,
      name: voice.name,
      lang: voice.lang,
      tier: "fallback",
      isConfirmedMale: false,
    };
  };

  // Reuse locked preference only if it is confirmed male (prevents accidentally locking
  // a female fallback that happened to load before real voices finished loading).
  if (preferredVoiceURI) {
    const locked = voices.find((v) => v.voiceURI === preferredVoiceURI);
    if (locked) {
      const classified = classify(locked);
      if (classified.isConfirmedMale) {
        return classified;
      }
    }
  }

  // Tier 1: British English male
  const gbMale =
    findByPriorityList(voices, BRITISH_MALE_PRIORITY, (l) => l.startsWith("en-gb")) ??
    voices.find((v) => normalizeLang(v.lang).startsWith("en-gb") && isExplicitlyMale(v.name));
  if (gbMale) {
    return classify(gbMale);
  }

  // Tier 2: Indian English male
  const inMale =
    findByPriorityList(voices, INDIAN_MALE_PRIORITY, (l) => l.startsWith("en-in")) ??
    voices.find((v) => normalizeLang(v.lang).startsWith("en-in") && isExplicitlyMale(v.name));
  if (inMale) {
    return classify(inMale);
  }

  // Tier 3: Other English male
  const otherMale =
    findByPriorityList(voices, OTHER_ENGLISH_MALE_PRIORITY, (l) => l.startsWith("en")) ??
    voices.find((v) => normalizeLang(v.lang).startsWith("en") && isExplicitlyMale(v.name));
  if (otherMale) {
    return classify(otherMale);
  }

  // Tier 4: Honest fallback (never claims to be a confirmed male voice)
  const fallback =
    voices.find((v) => normalizeLang(v.lang).startsWith("en-gb") && !isKnownFemale(v.name)) ??
    voices.find((v) => normalizeLang(v.lang).startsWith("en-in") && !isKnownFemale(v.name)) ??
    voices.find((v) => normalizeLang(v.lang).startsWith("en") && !isKnownFemale(v.name)) ??
    voices.find((v) => normalizeLang(v.lang).startsWith("en-gb")) ??
    voices.find((v) => normalizeLang(v.lang).startsWith("en-in")) ??
    voices.find((v) => normalizeLang(v.lang).startsWith("en")) ??
    null;

  return fallback
    ? {
        voice: fallback,
        voiceURI: fallback.voiceURI,
        name: fallback.name,
        lang: fallback.lang,
        tier: "fallback",
        isConfirmedMale: false,
      }
    : {
        voice: null,
        voiceURI: null,
        name: null,
        lang: "en-GB",
        tier: "none",
        isConfirmedMale: false,
      };
}
