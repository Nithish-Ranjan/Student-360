"use client";

import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Eye, EyeOff, Lock, Mail } from "lucide-react";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { loginSchema } from "@/features/auth/validation";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/alert";

export function LoginForm() {
  const searchParams = useSearchParams();
  const nextPath = searchParams.get("next");
  const safeNext =
    nextPath && nextPath.startsWith("/") && !nextPath.startsWith("//")
      ? nextPath
      : "/dashboard";
  const linkError = searchParams.get("error");
  const setupRequired = searchParams.get("setup") === "required" || !isSupabaseConfigured();

  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [showPassword, setShowPassword] = React.useState(false);
  const [fieldErrors, setFieldErrors] = React.useState<Record<string, string>>({});
  const [formError, setFormError] = React.useState<string | null>(
    linkError === "invalid_or_expired_link"
      ? "That verification or reset link is invalid or has expired. Please request a new one."
      : null
  );
  const [loading, setLoading] = React.useState(false);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFormError(null);
    setFieldErrors({});

    const parsed = loginSchema.safeParse({ email, password });
    if (!parsed.success) {
      const errors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? "form");
        if (!errors[key]) errors[key] = issue.message;
      }
      setFieldErrors(errors);
      return;
    }

    if (!isSupabaseConfigured()) {
      setFormError(
        "Supabase Cloud credentials are not configured yet. Copy .env.example to .env.local and add your project URL and anon key."
      );
      return;
    }

    setLoading(true);
    try {
      const supabase = createClient();
      const { data, error } = await supabase.auth.signInWithPassword({
        email: parsed.data.email,
        password: parsed.data.password,
      });

      if (error || !data.user) {
        const msg = error?.message ?? "";
        if (msg === "Invalid login credentials") {
          setFormError("Incorrect email address or password. Please try again.");
        } else if (msg.toLowerCase().includes("email not confirmed")) {
          setFormError(
            "Please verify your email address using the link we sent to your inbox before signing in."
          );
        } else {
          setFormError(msg || "Unable to sign in. Please verify your credentials.");
        }
        return;
      }

      // Check onboarding state to guide new students seamlessly.
      // If no profile row exists yet or onboarding is incomplete, send to /onboarding.
      const { data: profile, error: profileError } = await supabase
        .from("student_profiles")
        .select("onboarding_completed")
        .eq("id", data.user.id)
        .maybeSingle();

      const target =
        !profileError && (!profile || profile.onboarding_completed === false)
          ? "/onboarding"
          : safeNext;

      // Full navigation guarantees middleware & Server Components receive fresh session cookies.
      window.location.assign(target);
      return;
    } catch {
      setFormError("A network error occurred while signing in. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-4">
      {setupRequired && (
        <Alert variant="warning" title="Supabase setup required">
          Add <code>NEXT_PUBLIC_SUPABASE_URL</code> and{" "}
          <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code> to <code>.env.local</code> to
          connect live authentication.
        </Alert>
      )}

      {formError && <Alert variant="danger">{formError}</Alert>}

      <Input
        label="Email address"
        name="email"
        type="email"
        autoComplete="email"
        placeholder="you@university.edu"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        error={fieldErrors.email}
        leftIcon={<Mail className="h-4 w-4" />}
        required
      />

      <div className="space-y-1">
        <Input
          label="Password"
          name="password"
          type={showPassword ? "text" : "password"}
          autoComplete="current-password"
          placeholder="Enter your password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          error={fieldErrors.password}
          leftIcon={<Lock className="h-4 w-4" />}
          rightSlot={
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              className="flex h-8 w-8 items-center justify-center rounded-md text-ink-muted hover:text-ink hover:bg-canvas-subtle transition-colors cursor-pointer"
            >
              {showPassword ? (
                <EyeOff className="h-4 w-4" />
              ) : (
                <Eye className="h-4 w-4" />
              )}
            </button>
          }
          required
        />
        <div className="flex justify-end pt-0.5">
          <Link
            href="/forgot-password"
            className="text-xs font-medium text-emerald hover:text-emerald-hover underline-offset-4 hover:underline"
          >
            Forgot password?
          </Link>
        </div>
      </div>

      <Button
        type="submit"
        size="lg"
        loading={loading}
        className="w-full mt-2"
      >
        Sign in to STUDENT 360
      </Button>
    </form>
  );
}
