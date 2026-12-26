import type { Metadata } from "next";
import Link from "next/link";
import { KeyRound, Link2, LogOut, ShieldCheck, UserCheck } from "lucide-react";
import { requireProfilePageSession } from "@/lib/security/session";
import { AppShell } from "@/components/layout/app-shell";
import {
  Badge,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { JarvisVoiceStatus } from "@/components/jarvis/jarvis-voice-status";
import { formatShortDate } from "@/utils/cn";

export const metadata: Metadata = {
  title: "Settings",
};

export default async function SettingsPage() {
  const { userEmail, profile } = await requireProfilePageSession();

  return (
    <AppShell userName={profile.full_name} userEmail={userEmail}>
      <div className="space-y-6 max-w-4xl">
        <header className="flex flex-wrap items-end justify-between gap-4 border-b border-border-subtle pb-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-gold-hover">
              Preferences &amp; Security
            </p>
            <h1 className="mt-1 font-display text-[30px] sm:text-[34px] font-medium text-ink tracking-[-0.025em]">
              Settings
            </h1>
            <p className="mt-1 text-sm text-ink-muted">
              Review your account security, privacy protections, and session controls.
            </p>
          </div>
          <Link href="/profile">
            <Button variant="outline" size="sm">
              Back to profile
            </Button>
          </Link>
        </header>

        <Card>
          <CardHeader>
            <div className="flex items-center gap-2.5">
              <UserCheck className="h-5 w-5 text-emerald" />
              <div>
                <CardTitle>Account information</CardTitle>
                <CardDescription>Verified Supabase Auth identity</CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
            <div className="rounded-[var(--radius-md)] border border-border-subtle bg-canvas-subtle/60 px-4 py-3">
              <p className="text-xs font-medium text-ink-subtle uppercase tracking-[0.08em]">
                Email address
              </p>
              <p className="mt-1 font-medium text-ink break-all">{userEmail}</p>
            </div>
            <div className="rounded-[var(--radius-md)] border border-border-subtle bg-canvas-subtle/60 px-4 py-3">
              <p className="text-xs font-medium text-ink-subtle uppercase tracking-[0.08em]">
                Account created
              </p>
              <p className="mt-1 font-medium text-ink">
                {formatShortDate(profile.created_at)}
              </p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="h-5 w-5 text-emerald" />
              <div>
                <CardTitle>Privacy &amp; permissions</CardTitle>
                <CardDescription>
                  Strict single-student isolation enforced at the database layer.
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-3 text-sm text-ink-secondary leading-relaxed">
            <div className="flex items-start justify-between gap-4 py-2 border-b border-border-subtle">
              <div>
                <p className="font-medium text-ink">Row Level Security (RLS)</p>
                <p className="text-xs text-ink-muted">
                  Only your authenticated session can read or update your profile and tasks.
                </p>
              </div>
              <Badge variant="success">Enforced</Badge>
            </div>
            <div className="flex items-start justify-between gap-4 py-2">
              <div>
                <p className="font-medium text-ink">Microphone access for JARVIS</p>
                <p className="text-xs text-ink-muted">
                  Requested only when you tap to speak. Never recorded or stored on disk.
                </p>
              </div>
              <Badge variant="neutral">Browser controlled</Badge>
            </div>
            <JarvisVoiceStatus />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center gap-2.5">
              <KeyRound className="h-5 w-5 text-emerald" />
              <div>
                <CardTitle>Security</CardTitle>
                <CardDescription>Manage your login password and recovery link.</CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent className="flex flex-wrap items-center justify-between gap-4">
            <p className="text-sm text-ink-secondary">
              Need to change your password? Request a secure recovery link sent to{" "}
              <strong className="text-ink">{userEmail}</strong>.
            </p>
            <Link href="/forgot-password">
              <Button variant="outline" size="sm">
                Reset password
              </Button>
            </Link>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center gap-2.5">
              <Link2 className="h-5 w-5 text-gold-hover" />
              <div>
                <CardTitle>Connected accounts</CardTitle>
                <CardDescription>
                  Manage external OAuth integrations with explicit opt-in consent.
                </CardDescription>
              </div>
            </div>
            <Badge variant="emerald">Available</Badge>
          </CardHeader>
          <CardContent className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-ink-muted">
              Connect GitHub securely inside Projects &amp; Portfolio (read-only profile &amp; repository selection).
            </p>
            <Link href="/modules/projects?tab=github" className="text-sm font-semibold text-emerald hover:underline">
              Open GitHub Integration
            </Link>
          </CardContent>
        </Card>

        <Card className="border-danger-border/70">
          <CardContent className="p-6 flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-sm font-semibold text-ink">Sign out of STUDENT 360</p>
              <p className="text-xs text-ink-muted">
                Ends your active Supabase session on this browser.
              </p>
            </div>
            <form action="/auth/signout" method="post">
              <Button type="submit" variant="danger" size="sm">
                <LogOut className="h-4 w-4" />
                Sign out
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </AppShell>
  );
}
