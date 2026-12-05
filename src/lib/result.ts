import { UserFacingError } from "@/lib/errors";

/** Shape every server action returns: exactly one of `data` / `error` is set. */
export type ActionResult<T> = { data: T; error: null } | { data: null; error: string };

export function ok<T>(data: T): ActionResult<T> {
  return { data, error: null };
}

export function fail(error: string): { data: null; error: string } {
  return { data: null, error };
}

export type Settled<T> = { ok: true; value: T } | { ok: false; error: string };

/** For page data loaders: one failing API (e.g. GA4) shows an inline message instead of breaking the page. */
export async function settle<T>(promise: Promise<T>, context: string): Promise<Settled<T>> {
  try {
    return { ok: true, value: await promise };
  } catch (err) {
    return { ok: false, error: toErrorMessage(err, context) };
  }
}

/** Turns any thrown value into a message for the UI, and logs the unexpected ones. */
export function toErrorMessage(err: unknown, context: string): string {
  if (err instanceof UserFacingError) return err.message;
  console.error(`[${context}]`, err);
  const detail = err instanceof Error && err.message ? ` (${err.message.slice(0, 160)})` : "";
  return `Something went wrong${detail}. Check the server terminal for details.`;
}
