import type { Metadata } from "next";
import { requireProfilePageSession } from "@/lib/security/session";
import { OnboardingWizard } from "@/features/profile/onboarding-wizard";

export const metadata: Metadata = {
  title: "Student Onboarding",
};

export default async function OnboardingPage() {
  const { profile } = await requireProfilePageSession();
  return <OnboardingWizard initialProfile={profile} />;
}
