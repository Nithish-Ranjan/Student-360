import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { AuthShell } from "@/features/auth/auth-shell";
import { LoginForm } from "@/features/auth/login-form";

export const metadata: Metadata = {
  title: "Sign In",
};

export default function LoginPage() {
  return (
    <AuthShell
      title="Welcome back"
      subtitle="Sign in with your student credentials to continue to your personal workspace."
      footer={
        <>
          New to STUDENT 360?{" "}
          <Link
            href="/register"
            className="font-semibold text-emerald hover:text-emerald-hover underline-offset-4 hover:underline"
          >
            Create your account
          </Link>
        </>
      }
    >
      <Suspense fallback={<div className="h-64 animate-pulse rounded-[var(--radius-lg)] bg-canvas-subtle" />}>
        <LoginForm />
      </Suspense>
    </AuthShell>
  );
}
