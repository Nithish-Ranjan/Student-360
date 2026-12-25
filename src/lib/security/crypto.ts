import crypto from "node:crypto";

const ALGORITHM = "aes-256-gcm";
const IV_LENGTH = 12;

function getEncryptionKey(): Buffer | null {
  const raw = process.env.GITHUB_TOKEN_ENCRYPTION_KEY?.trim();
  if (!raw || raw.includes("your-") || raw.length < 16) {
    return null;
  }
  return crypto.createHash("sha256").update(raw).digest();
}

export function isTokenEncryptionConfigured(): boolean {
  return getEncryptionKey() !== null;
}

/**
 * Encrypts sensitive server-side secrets (e.g., GitHub OAuth access tokens)
 * using AES-256-GCM before storing in the server-only Supabase vault table.
 */
export function encryptSecret(plaintext: string): string {
  const key = getEncryptionKey();
  if (!key) {
    throw new Error(
      "GITHUB_TOKEN_ENCRYPTION_KEY is not configured on the server."
    );
  }
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `${iv.toString("base64url")}.${authTag.toString("base64url")}.${encrypted.toString("base64url")}`;
}

export function decryptSecret(ciphertext: string): string {
  const key = getEncryptionKey();
  if (!key) {
    throw new Error(
      "GITHUB_TOKEN_ENCRYPTION_KEY is not configured on the server."
    );
  }
  const parts = ciphertext.split(".");
  if (parts.length !== 3) {
    throw new Error("Invalid encrypted token format.");
  }
  const [ivB64, tagB64, dataB64] = parts;
  const iv = Buffer.from(ivB64!, "base64url");
  const authTag = Buffer.from(tagB64!, "base64url");
  const encrypted = Buffer.from(dataB64!, "base64url");
  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(authTag);
  const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]);
  return decrypted.toString("utf8");
}

/**
 * Signs short-lived OAuth state values using HMAC-SHA256 to prevent CSRF.
 */
export function createSignedOAuthState(userId: string): string {
  const secret =
    process.env.GITHUB_CLIENT_SECRET?.trim() ||
    process.env.GITHUB_TOKEN_ENCRYPTION_KEY?.trim() ||
    "";
  if (!secret) {
    throw new Error("GitHub OAuth secret is not configured.");
  }
  const nonce = crypto.randomBytes(16).toString("base64url");
  const ts = String(Date.now());
  const payload = `${userId}.${ts}.${nonce}`;
  const sig = crypto
    .createHmac("sha256", secret)
    .update(payload)
    .digest("base64url");
  return `${payload}.${sig}`;
}

export function verifySignedOAuthState(
  state: string,
  expectedUserId: string,
  maxAgeMs = 10 * 60 * 1000
): boolean {
  const secret =
    process.env.GITHUB_CLIENT_SECRET?.trim() ||
    process.env.GITHUB_TOKEN_ENCRYPTION_KEY?.trim() ||
    "";
  if (!secret) return false;
  const parts = state.split(".");
  if (parts.length !== 4) return false;
  const [userId, ts, nonce, sig] = parts;
  if (!userId || !ts || !nonce || !sig) return false;
  if (userId !== expectedUserId) return false;
  const age = Date.now() - Number(ts);
  if (!Number.isFinite(age) || age < 0 || age > maxAgeMs) return false;

  const payload = `${userId}.${ts}.${nonce}`;
  const expectedSig = crypto
    .createHmac("sha256", secret)
    .update(payload)
    .digest("base64url");
  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}
