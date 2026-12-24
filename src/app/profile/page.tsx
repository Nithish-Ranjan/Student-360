import type { Metadata } from "next";
import Link from "next/link";
import { Settings } from "lucide-react";
import { requireProfilePageSession } from "@/lib/security/session";
import { AppShell } from "@/components/layout/app-shell";
import { ProfileEditor } from "@/features/profile/profile-editor";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = {
  title: "My Profile",
};

export default async function ProfilePage() {
  const { userEmail, profile } = await requireProfilePageSession();

  return (
    <AppShell userName={profile.full_name} userEmail={userEmail}>
      <div className="space-y-6 max-w-4xl">
        <header className="flex flex-wrap items-end justify-between gap-4 border-b border-border-subtle pb-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-gold-hover">
              Identity &amp; Academics
            </p>
            <h1 className="mt-1 font-display text-[30px] sm:text-[34px] font-medium text-ink tracking-[-0.025em]">
              My Profile
            </h1>
            <p className="mt-1 text-sm text-ink-muted">
              Every update is validated on the server and protected by Supabase Row
              Level Security.
            </p>
          </div>
          <Link href="/settings">
            <Button variant="outline" size="sm">
              <Settings className="h-4 w-4" />
              Account settings
            </Button>
          </Link>
        </header>

        <ProfileEditor initialProfile={profile} />
      </div>
    </AppShell>
  );
}
