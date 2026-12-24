import Link from "next/link";
import { BrandLogo } from "@/components/ui/brand-logo";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-canvas px-4">
      <div className="max-w-md w-full rounded-[var(--radius-xl)] bg-surface border border-border p-8 text-center shadow-sm">
        <div className="flex justify-center mb-5">
          <BrandLogo />
        </div>
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-gold-hover">
          Error 404
        </p>
        <h1 className="mt-2 font-display text-3xl font-medium text-ink">
          Page not found
        </h1>
        <p className="mt-2 text-sm text-ink-muted leading-relaxed">
          The page you are looking for does not exist or has been moved.
        </p>
        <div className="mt-6">
          <Link href="/dashboard">
            <Button variant="primary">Return to Dashboard</Button>
          </Link>
        </div>
      </div>
    </div>
  );
}
