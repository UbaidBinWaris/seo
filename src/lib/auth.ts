import { SignJWT, jwtVerify } from "jose";

export const SESSION_COOKIE = "seo_session";
export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 30;

function secretKey(): Uint8Array {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error("SESSION_SECRET must be set to at least 32 characters in .env");
  }
  return new TextEncoder().encode(secret);
}

export async function createSessionToken(): Promise<string> {
  return new SignJWT({})
    .setProtectedHeader({ alg: "HS256" })
    .setSubject("owner")
    .setIssuedAt()
    .setExpirationTime(`${SESSION_MAX_AGE_SECONDS}s`)
    .sign(secretKey());
}

export async function isValidSessionToken(token: string | undefined): Promise<boolean> {
  if (!token) return false;
  // Read the key outside the try: a missing secret is a config bug and must surface, not look like "logged out".
  const key = secretKey();
  try {
    await jwtVerify(token, key, { algorithms: ["HS256"], subject: "owner" });
    return true;
  } catch {
    return false;
  }
}

/** Only allow same-site relative redirects after login ("/x", never "//evil.com"). */
export function safeRedirectPath(next: string | null | undefined): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return "/";
  return next;
}
