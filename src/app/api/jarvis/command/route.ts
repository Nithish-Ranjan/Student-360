import { NextResponse } from "next/server";
import { z } from "zod";
import {
  containsSensitiveCredential,
  handleApiError,
  requireAuthenticatedUser,
} from "@/lib/security/auth";
import {
  interpretJarvisUtterance,
  JarvisEngineError,
  type JarvisProfileContext,
} from "@/lib/gemini/jarvis-engine";

const commandBodySchema = z.object({
  utterance: z.string().trim().min(1).max(600),
  mode: z.enum(["authenticated", "auth_onboarding"]).default("authenticated"),
  currentPath: z.string().trim().max(200).default("/dashboard"),
  followUpContext: z.string().trim().max(600).optional(),
  pendingActionSummary: z.string().trim().max(400).optional(),
});

export async function POST(request: Request) {
  try {
    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON payload." },
        { status: 400 }
      );
    }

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

    let profileContext: JarvisProfileContext | undefined;

    // Authenticated mode always requires a verified Supabase session
    if (parsed.data.mode === "authenticated") {
      const { user, supabase } = await requireAuthenticatedUser();
      const { data: profile } = await supabase
        .from("student_profiles")
        .select(
          "full_name, college_name, course_name, degree_type, department, course_duration_years, current_academic_year, expected_graduation_year, skills, interests, career_goals"
        )
        .eq("id", user.id)
        .maybeSingle();

      if (profile) {
        profileContext = profile as JarvisProfileContext;
      }
    }

    const decision = await interpretJarvisUtterance({
      ...parsed.data,
      profileContext,
    });
    return NextResponse.json({ decision });
  } catch (error) {
    if (error instanceof JarvisEngineError) {
      return NextResponse.json(
        { error: error.spokenMessage },
        { status: error.status }
      );
    }
    return handleApiError(error);
  }
}
