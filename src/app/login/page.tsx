import type { Metadata } from "next";
import type { JSX } from "react";
import { LoginForm } from "@/components/features/auth/LoginForm";
import { Aurora, BrandMark } from "@/components/layout/Brand";
import { APP_NAME } from "@/lib/constants";

export const metadata: Metadata = { title: "Log in" };

export default async function LoginPage({
  searchParams,
}: Readonly<{
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}>): Promise<JSX.Element> {
  const { next } = await searchParams;
  return (
    // The first screen anyone sees, so the aurora is strongest here.
    <main id="main" className="relative isolate flex min-h-screen items-center justify-center overflow-hidden px-4 py-16">
      <Aurora full />
      <div className="w-full max-w-sm">
        <div className="flex flex-col items-center text-center">
          <BrandMark id="brand-login" className="size-12" />
          <h1 className="mt-6 font-display text-3xl font-semibold tracking-tight">{APP_NAME}</h1>
          <p className="mt-2 max-w-xs text-sm text-muted-foreground">
            Your rankings on Google and your place in AI answers, in one private dashboard.
          </p>
        </div>
        <div className="surface mt-8 rounded-lg border border-border bg-card p-6">
          <p className="text-sm text-muted-foreground">Enter the password from your .env file (APP_PASSWORD).</p>
          <LoginForm next={typeof next === "string" ? next : undefined} />
        </div>
      </div>
    </main>
  );
}
