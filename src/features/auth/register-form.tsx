"use client";

import * as React from "react";
import Link from "next/link";
import { Check, Eye, EyeOff, Lock, Mail, User } from "lucide-react";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import {
  evaluatePasswordStrength,
  registerSchema,
} from "@/features/auth/validation";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/alert";
import { cn } from "@/utils/cn";

export function RegisterForm() {
  const [fullName, setFullName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [confirmPassword, setConfirmPassword] = React.useState("");
  const [acceptTerms, setAcceptTerms] = React.useState(false);
  const [showPassword, setShowPassword] = React.useState(false);
  const [fieldErrors, setFieldErrors] = React.useState<Record<string, string>>({});
  const [formError, setFormError] = React.useState<string | null>(null);
  const [successMessage, setSuccessMessage] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(false);

  const strength = React.useMemo(
    () => evaluatePasswordStrength(password),
    [password]
  );

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFormError(null);
    setSuccessMessage(null);
    setFieldErrors({});

    const parsed = registerSchema.safeParse({
      fullName,
      email,
      password,
      confirmPassword,
      acceptTerms,
    });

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
      const origin =
        typeof window !== "undefined"
          ? window.location.origin
          : process.env.NEXT_PUBLIC_APP_URL ?? "";

      const { data, error } = await supabase.auth.signUp({
        email: parsed.data.email,
        password: parsed.data.password,
        options: {
          data: {
            full_name: parsed.data.fullName,
          },
          emailRedirectTo: `${origin}/auth/callback?next=/onboarding`,
        },
      });

      if (error) {
        setFormError(error.message);
        return;
      }

      // Supabase returns an empty identities array when email confirmations are on
      // and the email is already registered (to prevent account enumeration).
      if (
        data.user &&
        Array.isArray(data.user.identities) &&
        data.user.identities.length === 0
      ) {
        setFormError(
          "An account with this email address already exists. Please sign in or use Forgot password."
        );
        setPassword("");
        setConfirmPassword("");
        return;
      }

      if (data.session) {
        setSuccessMessage(
          "Your account has been created. Redirecting you to student onboarding..."
        );
        setPassword("");
        setConfirmPassword("");
        window.location.assign("/onboarding");
        return;
      }

      setSuccessMessage(
        `We have sent a verification link to ${parsed.data.email}. Please confirm your email address to activate your account and complete onboarding.`
      );
      setPassword("");
      setConfirmPassword("");
    } catch {
      setFormError("Unable to create your account right now. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  if (successMessage) {
    return (
      <div className="space-y-5">
        <Alert variant="success" title="Verify your email address">
          {successMessage}
        </Alert>
        <Link href="/login" className="block">
          <Button variant="outline" size="lg" className="w-full">
            Return to Sign In
          </Button>
        </Link>
      </div>
    );
  }

  const barColors = [
    "bg-border",
    "bg-danger",
    "bg-warning",
    "bg-sage",
    "bg-emerald",
  ];

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-4">
      {!isSupabaseConfigured() && (
        <Alert variant="warning" title="Supabase setup required">
          Configure <code>.env.local</code> with your Supabase Cloud URL and anon
          key to enable account registration.
        </Alert>
      )}

      {formError && <Alert variant="danger">{formError}</Alert>}

      <Input
        label="Full name"
        name="fullName"
        type="text"
        autoComplete="name"
        placeholder="e.g. Aarav Nair"
        value={fullName}
        onChange={(e) => setFullName(e.target.value)}
        error={fieldErrors.fullName}
        leftIcon={<User className="h-4 w-4" />}
        required
      />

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

      <div className="space-y-2">
        <Input
          label="Password"
          name="password"
          type={showPassword ? "text" : "password"}
          autoComplete="new-password"
          placeholder="Create a strong password"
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

        {password.length > 0 && (
          <div className="space-y-1.5 pt-0.5">
            <div className="grid grid-cols-4 gap-1.5">
              {[1, 2, 3, 4].map((segment) => (
                <div
                  key={segment}
                  className={cn(
                    "h-1.5 rounded-full transition-colors",
                    segment <= strength.score
                      ? barColors[strength.score]
                      : "bg-border-subtle"
                  )}
                />
              ))}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-ink-muted">
              <span>
                Strength:{" "}
                <strong className="font-semibold text-ink">{strength.label}</strong>
              </span>
              <div className="flex items-center gap-2.5">
                {[
                  { ok: strength.checks.length, text: "8+ chars" },
                  { ok: strength.checks.uppercase, text: "A–Z" },
                  { ok: strength.checks.number, text: "0–9" },
                ].map((rule) => (
                  <span
                    key={rule.text}
                    className={cn(
                      "inline-flex items-center gap-0.5",
                      rule.ok ? "text-emerald font-medium" : "text-ink-subtle"
                    )}
                  >
                    <Check className="h-3 w-3" />
                    {rule.text}
                  </span>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      <Input
        label="Confirm password"
        name="confirmPassword"
        type={showPassword ? "text" : "password"}
        autoComplete="new-password"
        placeholder="Re-enter your password"
        value={confirmPassword}
        onChange={(e) => setConfirmPassword(e.target.value)}
        error={fieldErrors.confirmPassword}
        leftIcon={<Lock className="h-4 w-4" />}
        required
      />

      <div className="space-y-1 pt-1">
        <label className="flex items-start gap-2.5 text-[13px] text-ink-secondary cursor-pointer select-none leading-snug">
          <input
            type="checkbox"
            checked={acceptTerms}
            onChange={(e) => setAcceptTerms(e.target.checked)}
            className="mt-0.5 h-4 w-4 rounded border-border-strong accent-emerald cursor-pointer"
          />
          <span>
            I agree to the STUDENT 360 Terms of Service and Privacy Policy for
            managing my academic profile securely.
          </span>
        </label>
        {fieldErrors.acceptTerms && (
          <p className="text-xs text-danger font-medium">
            {fieldErrors.acceptTerms}
          </p>
        )}
      </div>

      <Button
        type="submit"
        size="lg"
        loading={loading}
        className="w-full mt-2"
      >
        Create account
      </Button>
    </form>
  );
}
