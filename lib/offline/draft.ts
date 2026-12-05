"use client";

import { useCallback, useEffect, useRef } from "react";
import type { FieldValues, UseFormReset, UseFormWatch } from "react-hook-form";
import { toast } from "sonner";

const PREFIX = "policy-desk-draft:";
const MAX_AGE = 14 * 24 * 60 * 60 * 1000; // drafts older than two weeks are dropped

/**
 * Keeps what is typed in a form on this phone until it is saved. If the page is closed, the
 * network drops or the app crashes, the next visit to the same form brings the values back.
 */
export function useFormDraft<T extends FieldValues>(key: string, watch: UseFormWatch<T>, reset: UseFormReset<T>) {
  const storeKey = PREFIX + key;
  const initial = useRef<T | null>(null);

  useEffect(() => {
    initial.current = watch() as T;
    try {
      const raw = localStorage.getItem(storeKey);
      if (raw) {
        const { at, values } = JSON.parse(raw) as { at: number; values: T };
        if (Date.now() - at < MAX_AGE && JSON.stringify(values) !== JSON.stringify(initial.current)) {
          reset(values, { keepDefaultValues: true });
          toast.info("Unsaved changes restored from this phone", {
            duration: 8000,
            action: {
              label: "Discard",
              onClick: () => {
                localStorage.removeItem(storeKey);
                if (initial.current) reset(initial.current);
              },
            },
          });
        } else localStorage.removeItem(storeKey);
      }
    } catch {
      /* storage unavailable */
    }

    let t: ReturnType<typeof setTimeout> | undefined;
    const sub = watch((values) => {
      clearTimeout(t);
      t = setTimeout(() => {
        try {
          localStorage.setItem(storeKey, JSON.stringify({ at: Date.now(), values }));
        } catch {
          /* storage full or blocked */
        }
      }, 400);
    });
    return () => {
      clearTimeout(t);
      sub.unsubscribe();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storeKey]);

  /** Call after a successful save (or once the save is safely queued in the outbox). */
  return useCallback(() => {
    try {
      localStorage.removeItem(storeKey);
    } catch {
      /* ignore */
    }
  }, [storeKey]);
}
