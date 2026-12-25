import { NextResponse } from "next/server";
import { createAdminClient, isAdminSupabaseConfigured } from "@/lib/supabase/admin";
import {
  compareAttestedProfile,
  institutionalVerificationPayloadSchema,
  isInstitutionalVerifierConfigured,
  verifyWebhookSignature,
} from "@/lib/phase3/verification-provider";

/**
 * Server-to-server trusted Institutional Verification Webhook.
 *
 * Security:
 * - Authenticated strictly by HMAC-SHA256 signature (X-Verification-Signature)
 *   + replay-protected timestamp (X-Verification-Timestamp, ±5 min) using
 *   INSTITUTIONAL_VERIFICATION_WEBHOOK_SECRET.
 * - Students cannot invoke or spoof this endpoint.
 * - Verifies identity, institution, degree, duration & current year against
 *   stored student_profiles before permitting 'verified'.
 * - Records every outcome in public.academic_verification_audit_log.
 */
export async function POST(request: Request) {
  if (!isInstitutionalVerifierConfigured() || !isAdminSupabaseConfigured()) {
    return NextResponse.json(
      {
        error:
          "Institutional verification provider is not configured (requires INSTITUTIONAL_VERIFICATION_WEBHOOK_SECRET and SUPABASE_SERVICE_ROLE_KEY).",
      },
      { status: 503 }
    );
  }

  const rawBody = await request.text();
  const sigCheck = verifyWebhookSignature({
    rawBody,
    timestampHeader: request.headers.get("x-verification-timestamp"),
    signatureHeader: request.headers.get("x-verification-signature"),
    secret: process.env.INSTITUTIONAL_VERIFICATION_WEBHOOK_SECRET!.trim(),
  });

  if (!sigCheck.ok) {
    return NextResponse.json({ error: sigCheck.reason ?? "Unauthorized webhook." }, { status: 401 });
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = institutionalVerificationPayloadSchema.safeParse(parsedJson);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid verification payload." },
      { status: 400 }
    );
  }

  const payload = parsed.data;
  if (payload.current_academic_year > payload.course_duration_years) {
    return NextResponse.json(
      { error: "Attested current_academic_year cannot exceed course_duration_years." },
      { status: 400 }
    );
  }

  const admin = createAdminClient();
  const { data: profile, error: readErr } = await admin
    .from("student_profiles")
    .select(
      "id, email, college_name, degree_type, course_duration_years, current_academic_year, expected_graduation_year, academic_verification_status"
    )
    .eq("id", payload.user_id)
    .maybeSingle();

  if (readErr || !profile) {
    return NextResponse.json({ error: "Student profile not found." }, { status: 404 });
  }

  let finalStatus = payload.decision;
  let finalNotes = payload.notes ?? null;
  let verifiedAt: string | null = null;
  let verifiedSource: string | null = payload.verification_source;
  let verifiedRef: string | null = payload.verification_reference;

  // Enforce strict identity & academic timeline match before approving!
  if (finalStatus === "verified") {
    const check = compareAttestedProfile(profile, payload);
    if (!check.matches) {
      finalStatus = "requires_correction";
      verifiedAt = null;
      finalNotes = `Institutional attestation did not match student profile fields: ${check.mismatches.join(", ")}.`;
    } else {
      verifiedAt = new Date().toISOString();
    }
  } else {
    verifiedAt = null;
    if (finalStatus === "pending") {
      verifiedSource = null;
      verifiedRef = null;
    }
  }

  const { error: updErr } = await admin
    .from("student_profiles")
    .update({
      academic_verification_status: finalStatus,
      academic_verified_at: verifiedAt,
      academic_verification_source: verifiedSource,
      academic_verification_reference: verifiedRef,
      academic_verification_notes: finalNotes,
    })
    .eq("id", payload.user_id);

  if (updErr) {
    return NextResponse.json(
      { error: "Could not apply verification outcome. Ensure migration 0009 is applied." },
      { status: 500 }
    );
  }

  await admin.from("academic_verification_audit_log").insert({
    user_id: payload.user_id,
    previous_status: profile.academic_verification_status ?? "unverified",
    new_status: finalStatus,
    verification_source: payload.verification_source,
    verification_reference: payload.verification_reference,
    verified_snapshot: {
      email: profile.email,
      college_name: profile.college_name,
      degree_type: profile.degree_type,
      course_duration_years: profile.course_duration_years,
      current_academic_year: profile.current_academic_year,
      expected_graduation_year: profile.expected_graduation_year,
    },
    notes: finalNotes,
  });

  return NextResponse.json({
    updated: true,
    userId: payload.user_id,
    status: finalStatus,
    verifiedAt,
    verificationReference: verifiedRef,
  });
}
