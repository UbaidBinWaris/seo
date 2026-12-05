"use server";

import { createHash, timingSafeEqual } from "node:crypto";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createSessionToken, safeRedirectPath, SESSION_COOKIE, SESSION_MAX_AGE_SECONDS } from "@/lib/auth";
import { env } from "@/lib/env";
import { fail, ok, type ActionResult } from "@/lib/result";

const LoginSchema = z.object({
  password: z.string().min(1).max(200),
  next: z.string().max(500).optional(),
});

/** Constant-time comparison (hashing first makes the lengths equal). */
function passwordMatches(input: string, expected: string): boolean {
  const a = createHash("sha256").update(input).digest();
  const b = createHash("sha256").update(expected).digest();
  return timingSafeEqual(a, b);
}

export async function login(input: z.input<typeof LoginSchema>): Promise<ActionResult<{ redirectTo: string }>> {
  const parsed = LoginSchema.safeParse(input);
  if (!parsed.success) return fail("Enter your password.");

  if (!passwordMatches(parsed.data.password, env().APP_PASSWORD)) {
    await new Promise((resolve) => setTimeout(resolve, 800)); // slows down password guessing
    return fail("Wrong password.");
  }

  // Secure cookies only work over HTTPS; on plain http://localhost or a LAN address they would never be sent back.
  const isHttps = (await headers()).get("x-forwarded-proto") === "https";
  (await cookies()).set(SESSION_COOKIE, await createSessionToken(), {
    httpOnly: true,
    sameSite: "lax",
    secure: isHttps,
    path: "/",
    maxAge: SESSION_MAX_AGE_SECONDS,
  });
  return ok({ redirectTo: safeRedirectPath(parsed.data.next) });
}

export async function logout(): Promise<void> {
  (await cookies()).delete(SESSION_COOKIE);
  redirect("/login");
}
