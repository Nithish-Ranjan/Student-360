import { NextResponse } from "next/server";
import { z } from "zod";
import {
  containsSensitiveCredential,
  handleApiError,
  requireAuthenticatedUser,
} from "@/lib/security/auth";
import { interpretJarvisUtterance } from "@/lib/gemini/jarvis-engine";

const commandBodySchema = z.object({
  utterance: z.string().trim().min(1).max(600),
  mode: z.enum(["authenticated", "auth_onboarding"]).default("authenticated"),
  currentPath: z.string().trim().max(200).default("/dashboard"),
  followUpContext: z.string().trim().max(500).optional(),
});

export async function POST(request: Request) {
  try {
    const rawBody: unknown = await request.json();
    const parsed = commandBodySchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Please provide a valid voice command." },
        { status: 400 }
      );
    }

    // Never forward passwords or sensitive credentials to Gemini
    if (containsSensitiveCredential(parsed.data.utterance)) {
      return NextResponse.json({
        decision: {
          intent: "reply",
          spokenResponse:
            "For your security, please never speak passwords or secret credentials aloud. Enter them directly into the protected form field.",
        },
      });
    }

    // Authenticated mode always requires a verified Supabase session
    if (parsed.data.mode === "authenticated") {
      await requireAuthenticatedUser();
    }

    const decision = await interpretJarvisUtterance(parsed.data);
    return NextResponse.json({ decision });
  } catch (error) {
    return handleApiError(error);
  }
}
