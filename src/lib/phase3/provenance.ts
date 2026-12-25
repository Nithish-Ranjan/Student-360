import type { RecordKind, RecordVerificationStatus } from "../../types/phase3.ts";

export interface ProvenanceDisplay {
  label: string;
  description: string;
  variant: "neutral" | "success" | "warning" | "danger";
}

/**
 * Honest, unified provenance badge mapper for Scholarships, Opportunities,
 * and Higher Education entries. Never labels a directory portal as an active
 * individual listing or a user-submitted entry as verified.
 */
export function getRecordProvenanceDisplay(record: {
  user_id?: string | null;
  record_kind?: RecordKind | null;
  verification_status?: RecordVerificationStatus | null;
  last_verified_at?: string | null;
}): ProvenanceDisplay {
  if (record.verification_status === "stale") {
    return {
      label: "Stale · Re-check Required",
      description: "Information may be outdated. Verify directly on the official portal.",
      variant: "danger",
    };
  }
  if (record.user_id || record.record_kind === "user_submitted" || record.verification_status === "unverified") {
    return {
      label: "User Submitted · Unverified",
      description: "Added manually by you; not independently verified.",
      variant: "warning",
    };
  }
  if (record.record_kind === "opportunity_listing" && record.verification_status === "independently_verified") {
    return {
      label: "Independently Verified Listing",
      description: "Individual listing details checked against the official source.",
      variant: "success",
    };
  }
  return {
    label: "Official Directory",
    description: "Official portal reference — not necessarily an active individual listing.",
    variant: "neutral",
  };
}
