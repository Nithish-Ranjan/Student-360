import type { Metadata } from "next";
import Link from "next/link";
import { AuthShell } from "@/features/auth/auth-shell";
import { ForgotPasswordForm } from "@/features/auth/forgot-password-form";

export const metadata: Metadata = {
  title: "Forgot Password",
};

export default function ForgotPasswordPage() {
  return (
    <AuthShell
      title="Reset your password"
      subtitle="Enter the email associated with your STUDENT 360 account and we will send a secure recovery link."
      footer={
        <Link
          href="/login"
          className="font-semibold text-emerald hover:text-emerald-hover underline-offset-4 hover:underline"
        >
          Back to Sign In
        </Link>
      }
    >
      <ForgotPasswordForm />
    </AuthShell>
  );
}
