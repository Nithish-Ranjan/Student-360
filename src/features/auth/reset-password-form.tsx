"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, Lock } from "lucide-react";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { resetPasswordSchema } from "@/features/auth/validation";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/alert";

export function ResetPasswordForm() {
  const router = useRouter();
  const [password, setPassword] = React.useState("");
  const [confirmPassword, setConfirmPassword] = React.useState("");
  const [showPassword, setShowPassword] = React.useState(false);
  const [fieldErrors, setFieldErrors] = React.useState<Record<string, string>>({});
  const [formError, setFormError] = React.useState<string | null>(null);
  const [sessionValid, setSessionValid] = React.useState<boolean | null>(null);
  const [updated, setUpdated] = React.useState(false);
  const [loading, setLoading] = React.useState(false);

  React.useEffect(() => {
    if (!isSupabaseConfigured()) {
      setSessionValid(false);
      return;
    }
    const supabase = createClient();
    supabase.auth.getUser().then(({ data }) => {
      setSessionValid(Boolean(data.user));
    });
  }, []);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFormError(null);
    setFieldErrors({});

    const parsed = resetPasswordSchema.safeParse({ password, confirmPassword });
    if (!parsed.success) {
      const errors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? "form");
        if (!errors[key]) errors[key] = issue.message;
      }
      setFieldErrors(errors);
      return;
    }

    setLoading(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.updateUser({
        password: parsed.data.password,
      });

      if (error) {
        setFormError(error.message);
        return;
      }

      setUpdated(true);
      window.setTimeout(() => {
        router.push("/dashboard");
        router.refresh();
      }, 1500);
    } catch {
      setFormError("Unable to update your password. Please request a fresh link.");
    } finally {
      setLoading(false);
    }
  }

  if (sessionValid === false) {
    return (
      <div className="space-y-5">
        <Alert variant="warning" title="Recovery link expired or invalid">
          Please request a new password reset link from the forgot password page.
        </Alert>
        <Link href="/forgot-password" className="block">
          <Button variant="primary" size="lg" className="w-full">
            Request new reset link
          </Button>
        </Link>
      </div>
    );
  }

  if (updated) {
    return (
      <Alert variant="success" title="Password updated">
        Your password has been updated securely. Redirecting you to your dashboard...
      </Alert>
    );
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-4">
      {formError && <Alert variant="danger">{formError}</Alert>}
      <Input
        label="New password"
        name="password"
        type={showPassword ? "text" : "password"}
        autoComplete="new-password"
        placeholder="Create a strong new password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        error={fieldErrors.password}
        leftIcon={<Lock className="h-4 w-4" />}
        rightSlot={
          <button
            type="button"
            onClick={() => setShowPassword((prev) => !prev)}
            aria-label={showPassword ? "Hide password" : "Show password"}
            className="flex h-8 w-8 items-center justify-center rounded-md text-ink-muted hover:text-ink hover:bg-canvas-subtle cursor-pointer"
          >
            {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        }
        required
      />
      <Input
        label="Confirm new password"
        name="confirmPassword"
        type={showPassword ? "text" : "password"}
        autoComplete="new-password"
        placeholder="Re-enter your new password"
        value={confirmPassword}
        onChange={(e) => setConfirmPassword(e.target.value)}
        error={fieldErrors.confirmPassword}
        leftIcon={<Lock className="h-4 w-4" />}
        required
      />
      <Button
        type="submit"
        size="lg"
        loading={loading || sessionValid === null}
        className="w-full"
      >
        Save new password
      </Button>
    </form>
  );
}
