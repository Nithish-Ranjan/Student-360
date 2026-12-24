"use client";

import * as React from "react";
import Link from "next/link";
import { Mail } from "lucide-react";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { forgotPasswordSchema } from "@/features/auth/validation";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/alert";

export function ForgotPasswordForm() {
  const [email, setEmail] = React.useState("");
  const [fieldError, setFieldError] = React.useState<string | null>(null);
  const [formError, setFormError] = React.useState<string | null>(null);
  const [sent, setSent] = React.useState(false);
  const [loading, setLoading] = React.useState(false);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFieldError(null);
    setFormError(null);

    const parsed = forgotPasswordSchema.safeParse({ email });
    if (!parsed.success) {
      setFieldError(parsed.error.issues[0]?.message ?? "Enter a valid email address.");
      return;
    }

    if (!isSupabaseConfigured()) {
      setFormError("Supabase Cloud is not configured in this environment.");
      return;
    }

    setLoading(true);
    try {
      const supabase = createClient();
      const origin = typeof window !== "undefined" ? window.location.origin : "";
      const { error } = await supabase.auth.resetPasswordForEmail(parsed.data.email, {
        redirectTo: `${origin}/auth/callback?next=/reset-password`,
      });

      if (error) {
        setFormError(error.message);
        return;
      }

      setSent(true);
    } catch {
      setFormError("Unable to send reset instructions right now. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  if (sent) {
    return (
      <div className="space-y-5">
        <Alert variant="success" title="Reset link sent">
          If an account exists for <strong>{email}</strong>, a password recovery
          link has been emailed to you. Please check your inbox and spam folder.
        </Alert>
        <Link href="/login" className="block">
          <Button variant="outline" size="lg" className="w-full">
            Return to Sign In
          </Button>
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-4">
      {formError && <Alert variant="danger">{formError}</Alert>}
      <Input
        label="Registered email address"
        name="email"
        type="email"
        autoComplete="email"
        placeholder="you@university.edu"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        error={fieldError ?? undefined}
        leftIcon={<Mail className="h-4 w-4" />}
        required
      />
      <Button type="submit" size="lg" loading={loading} className="w-full">
        Send recovery link
      </Button>
    </form>
  );
}
