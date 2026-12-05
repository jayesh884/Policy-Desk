"use client";

import { useEffect } from "react";
import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";

// A tab left open across a deploy asks for files that no longer exist: reload once to get the new version.
const STALE = /Failed to find Server Action|ChunkLoadError|Loading chunk|dynamically imported module|older or newer deployment/i;
const KEY = "error-auto-reload-at";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const stale = STALE.test(error.message ?? "");

  useEffect(() => {
    console.error(error);
    if (!stale) return;
    try {
      const last = Number(sessionStorage.getItem(KEY) ?? 0);
      if (Date.now() - last < 30_000) return; // already tried: don't loop
      sessionStorage.setItem(KEY, String(Date.now()));
    } catch {
      /* storage blocked: still reload once */
    }
    window.location.reload();
  }, [error, stale]);

  return (
    <div className="flex min-h-[60dvh] flex-col items-center justify-center px-4 text-center">
      <AlertTriangle className="mb-3 h-10 w-10 text-amber-600" />
      <h1 className="text-xl font-semibold">{stale ? "Updating the app…" : "Something went wrong"}</h1>
      <p className="mt-1 max-w-md text-sm text-muted-foreground">
        {stale ? "A new version was published. Reloading the page." : "The page could not be loaded. Please try again."}
      </p>
      {!stale && (
        <p className="mt-2 max-w-md break-words text-xs text-muted-foreground/80">
          {error.digest ? `Reference: ${error.digest}` : error.message ? `Details: ${error.message.slice(0, 200)}` : null}
        </p>
      )}
      <div className="mt-5 flex gap-2">
        <Button onClick={reset}>Try again</Button>
        <Button variant="outline" onClick={() => window.location.reload()}>
          Reload page
        </Button>
      </div>
    </div>
  );
}
