/**
 * Canonical URL resolution shared by Next.js metadata, Supabase Auth redirects,
 * and GitHub OAuth callbacks.
 *
 * Precedence:
 *   1. Explicit NEXT_PUBLIC_APP_URL (when valid http/https URL)
 *   2. Vercel production domain (VERCEL_PROJECT_PRODUCTION_URL)
 *   3. Vercel deployment domain (VERCEL_URL)
 *   4. http://localhost:3000 (local development only)
 */
export function getAppBaseUrl(): string {
  const explicit = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (explicit && /^https?:\/\//i.test(explicit)) {
    return explicit.replace(/\/+$/, "");
  }

  const vercelProd = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
  if (vercelProd) {
    return `https://${vercelProd.replace(/^https?:\/\//i, "").replace(/\/+$/, "")}`;
  }

  const vercelUrl = process.env.VERCEL_URL?.trim();
  if (vercelUrl) {
    return `https://${vercelUrl.replace(/^https?:\/\//i, "").replace(/\/+$/, "")}`;
  }

  return "http://localhost:3000";
}

/**
 * Resolves the external request origin accurately behind Vercel / reverse proxies.
 */
export function getRequestOrigin(request: Request): string {
  const forwardedHost = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  const forwardedProto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();

  if (forwardedHost) {
    const proto = forwardedProto === "http" || forwardedProto === "https"
      ? forwardedProto
      : forwardedHost.startsWith("localhost") || forwardedHost.startsWith("127.0.0.1")
      ? "http"
      : "https";
    return `${proto}://${forwardedHost}`;
  }

  return new URL(request.url).origin;
}
