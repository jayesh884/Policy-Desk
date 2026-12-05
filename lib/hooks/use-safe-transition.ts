"use client";

import { useCallback, useTransition } from "react";
import { toast } from "sonner";

/*
 * React 19 sends an error thrown inside a transition to the nearest error boundary, which
 * replaces the whole page with "Something went wrong". A server action call throws when the
 * network drops (mobile), the server times out on a heavy task, or a new version was deployed
 * while the page was open. This hook catches those and shows a toast instead; the page stays.
 */

const isStaleBuild = (msg: string) =>
  /Failed to find Server Action|ChunkLoadError|Loading chunk|dynamically imported module|older or newer deployment/i.test(msg);

let reloading = false;

export function reportActionError(e: unknown) {
  const msg = e instanceof Error ? e.message : String(e ?? "");
  // Next.js redirect()/notFound() travel as errors: let them through untouched.
  const digest = (e as { digest?: unknown } | null)?.digest;
  if (typeof digest === "string" && /^NEXT_(REDIRECT|NOT_FOUND|HTTP_ERROR_FALLBACK)/.test(digest)) throw e;

  if (isStaleBuild(msg)) {
    if (!reloading) {
      reloading = true;
      toast.info("The app was updated. Reloading…");
      setTimeout(() => window.location.reload(), 900);
    }
    return;
  }
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    toast.error("No internet connection. Nothing was lost; try again when you are back online.", { duration: 8000 });
    return;
  }
  if (/fetch|network|load failed|timeout|aborted|unexpected response|504|502|503/i.test(msg)) {
    toast.error("The server did not answer in time. Check your connection and try again. Refresh the page to see what was saved.", {
      duration: 10000,
    });
    return;
  }
  toast.error(msg ? `Something went wrong: ${msg}` : "Something went wrong. Please try again.", { duration: 10000 });
}

/** Drop-in for useTransition(): same [pending, start], but a failed call shows a toast instead of crashing the page. */
export function useSafeTransition(): [boolean, (fn: () => unknown) => void] {
  const [pending, start] = useTransition();
  const run = useCallback(
    (fn: () => unknown) =>
      start(async () => {
        try {
          await fn();
        } catch (e) {
          reportActionError(e);
        }
      }),
    [],
  );
  return [pending, run];
}
