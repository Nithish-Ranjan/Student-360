import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Compass } from "lucide-react";
import { requireProfilePageSession } from "@/lib/security/session";
import { AppShell } from "@/components/layout/app-shell";
import { findFutureModule } from "@/components/layout/nav-config";
import { Badge, Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = {
  title: "Planned Module",
};

export default async function FutureModulePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const mod = findFutureModule(slug);
  if (!mod) {
    notFound();
  }

  const { userEmail, profile } = await requireProfilePageSession();

  return (
    <AppShell userName={profile.full_name} userEmail={userEmail}>
      <div className="max-w-3xl space-y-6">
        <Link
          href="/dashboard"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-muted hover:text-emerald transition-colors"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Dashboard
        </Link>

        <Card className="p-2">
          <CardContent className="p-8 sm:p-10 text-center space-y-4">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-gold-soft border border-gold-border text-gold-hover">
              <Compass className="h-6 w-6" />
            </div>
            <Badge variant="gold">Scheduled for Phase {mod.phase}</Badge>
            <h1 className="font-display text-3xl font-medium text-ink tracking-[-0.02em]">
              {mod.label}
            </h1>
            <p className="mx-auto max-w-lg text-[15px] text-ink-muted leading-relaxed">
              {mod.description}
            </p>
            <p className="mx-auto max-w-md text-xs text-ink-subtle pt-2">
              This navigation destination is reserved as part of the Phase 1
              architecture so future modules plug in cleanly without fake data or
              premature complexity.
            </p>
            <div className="pt-4 flex justify-center gap-3">
              <Link href="/dashboard">
                <Button variant="primary">Return to Dashboard</Button>
              </Link>
              <Link href="/profile">
                <Button variant="outline">Review My Profile</Button>
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>
    </AppShell>
  );
}
