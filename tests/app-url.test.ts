import assert from "node:assert/strict";
import { describe, it, afterEach } from "node:test";
import { getAppBaseUrl, getRequestOrigin } from "../src/lib/config/app-url.ts";

const ENV_KEYS = [
  "NEXT_PUBLIC_APP_URL",
  "VERCEL_PROJECT_PRODUCTION_URL",
  "VERCEL_URL",
] as const;

const savedEnv: Record<string, string | undefined> = {};
for (const key of ENV_KEYS) {
  savedEnv[key] = process.env[key];
}

afterEach(() => {
  for (const key of ENV_KEYS) {
    if (savedEnv[key] === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = savedEnv[key];
    }
  }
});

describe("getAppBaseUrl", () => {
  it("prefers explicit NEXT_PUBLIC_APP_URL without trailing slash", () => {
    process.env.NEXT_PUBLIC_APP_URL = "https://student360.vercel.app/";
    process.env.VERCEL_PROJECT_PRODUCTION_URL = "other.vercel.app";
    assert.equal(getAppBaseUrl(), "https://student360.vercel.app");
  });

  it("falls back to VERCEL_PROJECT_PRODUCTION_URL over VERCEL_URL", () => {
    delete process.env.NEXT_PUBLIC_APP_URL;
    process.env.VERCEL_PROJECT_PRODUCTION_URL = "student360.vercel.app";
    process.env.VERCEL_URL = "preview-abc.vercel.app";
    assert.equal(getAppBaseUrl(), "https://student360.vercel.app");
  });

  it("falls back to VERCEL_URL when production URL is unset", () => {
    delete process.env.NEXT_PUBLIC_APP_URL;
    delete process.env.VERCEL_PROJECT_PRODUCTION_URL;
    process.env.VERCEL_URL = "preview-abc.vercel.app";
    assert.equal(getAppBaseUrl(), "https://preview-abc.vercel.app");
  });

  it("falls back to localhost only when no explicit or Vercel URL is set", () => {
    delete process.env.NEXT_PUBLIC_APP_URL;
    delete process.env.VERCEL_PROJECT_PRODUCTION_URL;
    delete process.env.VERCEL_URL;
    assert.equal(getAppBaseUrl(), "http://localhost:3000");
  });
});

describe("getRequestOrigin", () => {
  it("uses x-forwarded-proto and x-forwarded-host behind Vercel proxy", () => {
    const req = new Request("http://internal:3000/auth/callback?code=123", {
      headers: {
        "x-forwarded-host": "student360.vercel.app",
        "x-forwarded-proto": "https",
      },
    });
    assert.equal(getRequestOrigin(req), "https://student360.vercel.app");
  });

  it("falls back to request.url origin when proxy headers are absent", () => {
    const req = new Request("http://localhost:3000/auth/callback?code=123");
    assert.equal(getRequestOrigin(req), "http://localhost:3000");
  });
});
