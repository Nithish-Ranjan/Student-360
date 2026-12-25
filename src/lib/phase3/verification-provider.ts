import crypto from "node:crypto";
import { z } from "zod";

/**
 * Trusted server-only Institutional Academic Verification Integration Contract.
 *
 * Used by POST /api/verification/institutional-callback (partner SSO, DigiLocker,
 * or registrar webhook). Students CANNOT call this endpoint without possessing
 * the server-only HMAC-SHA256 signing secret INSTITUTIONAL_VERIFICATION_WEBHOOK_SECRET.
 */

export const institutionalVerificationPayloadSchema = z.object({
  user_id: z.string().uuid(),
  email: z.string().trim().email(),
  institution: z.string().trim().min(2).max(160),
  degree_type: z.string().trim().min(2).max(120),
  course_duration_years: z.number().int().min(1).max(8),
  current_academic_year: z.number().int().min(1).max(8),
  decision: z.enum(["pending", "verified", "rejected", "requires_correction"]),
  verification_source: z.string().trim().min(2).max(120),
  verification_reference: z.string().trim().min(3).max(160),
  notes: z.string().trim().max(1000).optional().nullable(),
});

export type InstitutionalVerificationPayload = z.infer<
  typeof institutionalVerificationPayloadSchema
>;

export function isInstitutionalVerifierConfigured(): boolean {
  const secret = process.env.INSTITUTIONAL_VERIFICATION_WEBHOOK_SECRET?.trim();
  return Boolean(secret && secret.length >= 32 && !secret.includes("your-"));
}

export function computeVerificationSignature(
  rawBody: string,
  timestamp: string,
  secret: string
): string {
  return crypto
    .createHmac("sha256", secret)
    .update(`${timestamp}.${rawBody}`)
    .digest("hex");
}

export function verifyWebhookSignature(options: {
  rawBody: string;
  timestampHeader: string | null;
  signatureHeader: string | null;
  secret: string;
  maxAgeSeconds?: number;
}): { ok: boolean; reason?: string } {
  const { rawBody, timestampHeader, signatureHeader, secret, maxAgeSeconds = 300 } = options;
  if (!timestampHeader || !signatureHeader) {
    return { ok: false, reason: "Missing X-Verification-Timestamp or X-Verification-Signature header." };
  }
  const tsNum = Number(timestampHeader);
  if (!Number.isFinite(tsNum)) {
    return { ok: false, reason: "Invalid verification timestamp header." };
  }
  const ageSec = Math.abs(Math.floor(Date.now() / 1000) - tsNum);
  if (ageSec > maxAgeSeconds) {
    return { ok: false, reason: "Verification webhook timestamp outside allowed 5-minute window." };
  }

  const provided = signatureHeader.trim().replace(/^sha256=/i, "");
  const expected = computeVerificationSignature(rawBody, timestampHeader.trim(), secret);
  if (provided.length !== expected.length) {
    return { ok: false, reason: "Invalid verification signature." };
  }
  const valid = crypto.timingSafeEqual(
    Buffer.from(provided, "utf8"),
    Buffer.from(expected, "utf8")
  );
  return valid ? { ok: true } : { ok: false, reason: "Invalid verification signature." };
}

/**
 * Verifies that every identity & academic field attested by the external
 * institutional verifier strictly matches the student's stored profile.
 * Any mismatch refuses approval and yields 'requires_correction'.
 */
export function compareAttestedProfile(
  stored: {
    email: string;
    college_name: string | null;
    degree_type: string | null;
    course_duration_years: number | null;
    current_academic_year: number | null;
  },
  attested: InstitutionalVerificationPayload
): { matches: boolean; mismatches: string[] } {
  const mismatches: string[] = [];
  const norm = (s: string | null | undefined) => (s ?? "").trim().toLowerCase().replace(/\s+/g, " ");

  if (norm(stored.email) !== norm(attested.email)) mismatches.push("email");
  if (norm(stored.college_name) !== norm(attested.institution)) mismatches.push("institution");
  if (norm(stored.degree_type) !== norm(attested.degree_type)) mismatches.push("degree_type");
  if (stored.course_duration_years !== attested.course_duration_years) mismatches.push("course_duration_years");
  if (stored.current_academic_year !== attested.current_academic_year) mismatches.push("current_academic_year");

  return { matches: mismatches.length === 0, mismatches };
}
