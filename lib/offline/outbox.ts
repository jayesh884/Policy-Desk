"use client";

import { useSyncExternalStore } from "react";
import { updateCustomerAction } from "@/app/(admin)/customers/actions";
import { bulkMarkPremiumPaidAction, markPremiumPaidAction, setManualStatusAction, updatePolicyAction } from "@/app/(admin)/policies/actions";
import { setHeightWeightAction, setLoanClosedAction, setValueVisibilityAction } from "@/app/(admin)/policies/value-actions";
import { saveTemplateAction } from "@/app/(admin)/messages/actions";
import { saveAgentSettingsAction } from "@/app/(admin)/settings/actions";
import { setPortalAccessAction } from "@/app/(admin)/portal-access/actions";

/*
 * Offline outbox. When a save cannot reach the server (no internet, timeout), the call is kept
 * in this phone's storage and sent again automatically once the app is back online.
 *
 * Only actions that are safe to send late are listed: they overwrite with the same values
 * (editing a customer or policy, settings) or carry the value the agent saw and refuse if it
 * changed meanwhile (F.U.P. updates). Creating, deleting, importing and sending stay online-only,
 * because a late or repeated call could make duplicates.
 */
const ACTIONS = {
  updateCustomer: updateCustomerAction,
  updatePolicy: updatePolicyAction,
  markPremiumPaid: markPremiumPaidAction,
  bulkMarkPremiumPaid: bulkMarkPremiumPaidAction,
  setManualStatus: setManualStatusAction,
  setHeightWeight: setHeightWeightAction,
  setValueVisibility: setValueVisibilityAction,
  setLoanClosed: setLoanClosedAction,
  saveTemplate: saveTemplateAction,
  saveAgentSettings: saveAgentSettingsAction,
  setPortalAccess: setPortalAccessAction,
} as const;

export type QueueableAction = keyof typeof ACTIONS;
type Fn<N extends QueueableAction> = (typeof ACTIONS)[N];
type Res<N extends QueueableAction> = Awaited<ReturnType<Fn<N>>>;

export type OutboxItem = { id: string; name: QueueableAction; args: unknown[]; label: string; at: number };
export type OutboxFailure = { id: string; label: string; error: string; at: number };

const KEY = "policy-desk-outbox-v1";
const FAIL_KEY = "policy-desk-outbox-failed-v1";

type State = { items: OutboxItem[]; failed: OutboxFailure[] };
const EMPTY: State = { items: [], failed: [] };
let state: State | null = null;
const listeners = new Set<() => void>();

function load(): State {
  if (state) return state;
  try {
    state = {
      items: JSON.parse(localStorage.getItem(KEY) ?? "[]") as OutboxItem[],
      failed: JSON.parse(localStorage.getItem(FAIL_KEY) ?? "[]") as OutboxFailure[],
    };
  } catch {
    state = { items: [], failed: [] };
  }
  return state;
}

function save(next: State) {
  state = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(next.items));
    localStorage.setItem(FAIL_KEY, JSON.stringify(next.failed.slice(-20)));
  } catch {
    /* storage full or blocked: the queue still lives until the tab closes */
  }
  listeners.forEach((l) => l());
}

export function useOutbox(): State {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      const onStorage = (e: StorageEvent) => {
        if (e.key === KEY || e.key === FAIL_KEY) {
          state = null; // another tab changed it
          l();
        }
      };
      window.addEventListener("storage", onStorage);
      return () => {
        listeners.delete(l);
        window.removeEventListener("storage", onStorage);
      };
    },
    load,
    () => EMPTY,
  );
}

export function dismissFailures() {
  save({ ...load(), failed: [] });
}

/** True for errors where the request never got a clear answer (offline, timeout, dropped connection). */
export function isNetworkError(e: unknown): boolean {
  if (typeof navigator !== "undefined" && navigator.onLine === false) return true;
  const msg = e instanceof Error ? e.message : String(e ?? "");
  return /failed to fetch|fetch failed|network|load failed|timeout|timed out|aborted|unexpected response|connection|50[234]/i.test(msg);
}

/** How many leading arguments identify "the same thing" (a newer save replaces the older one). */
const DEDUPE: Partial<Record<QueueableAction, number>> = {
  updateCustomer: 1,
  updatePolicy: 1,
  setHeightWeight: 1,
  setPortalAccess: 1,
  setLoanClosed: 1,
  setValueVisibility: 2,
  saveTemplate: 2,
  saveAgentSettings: 0,
};

function enqueue(name: QueueableAction, args: unknown[], label: string) {
  const s = load();
  // A newer save of the same thing replaces the older one (e.g. editing the same customer twice offline).
  // F.U.P. and status changes are never merged: each one is its own step.
  const keyArgs = DEDUPE[name];
  const sameTarget = (it: OutboxItem) =>
    keyArgs !== undefined && it.name === name && JSON.stringify(it.args.slice(0, keyArgs)) === JSON.stringify(args.slice(0, keyArgs));
  const items = s.items.filter((it) => !sameTarget(it));
  items.push({ id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, name, args, label, at: Date.now() });
  save({ ...s, items });
}

export type Queued = { ok: true; queued: true; data?: undefined; error?: undefined };

/**
 * Calls a server action; if the network fails, keeps it in the outbox and returns
 * `{ ok: true, queued: true }` so the screen can say "saved on this phone".
 */
export async function runOrQueue<N extends QueueableAction>(name: N, label: string, ...args: Parameters<Fn<N>>): Promise<Res<N> | Queued> {
  const fn = ACTIONS[name] as unknown as (...a: unknown[]) => Promise<Res<N>>;
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    enqueue(name, args, label);
    return { ok: true, queued: true };
  }
  try {
    return await fn(...args);
  } catch (e) {
    if (!isNetworkError(e)) throw e;
    enqueue(name, args, label);
    return { ok: true, queued: true };
  }
}

export const isQueued = (r: unknown): r is Queued => !!r && typeof r === "object" && (r as Queued).queued === true;

let flushing = false;

/** Sends waiting saves in order. Stops at the first network error and tries again later. */
export async function flushOutbox(): Promise<{ sent: number; failed: number }> {
  if (flushing) return { sent: 0, failed: 0 };
  flushing = true;
  let sent = 0;
  let failed = 0;
  try {
    for (;;) {
      const s = load();
      const item = s.items[0];
      if (!item) break;
      const fn = ACTIONS[item.name] as unknown as ((...a: unknown[]) => Promise<{ ok: boolean; error?: string }>) | undefined;
      if (!fn) {
        save({ ...s, items: s.items.slice(1) });
        continue;
      }
      let res: { ok: boolean; error?: string };
      try {
        res = await fn(...item.args);
      } catch (e) {
        if (isNetworkError(e)) break; // still offline: keep it
        res = { ok: false, error: (e as Error).message };
      }
      const now = load();
      const rest = now.items.filter((it) => it.id !== item.id);
      if (res.ok) {
        sent++;
        save({ ...now, items: rest });
      } else {
        failed++;
        save({ items: rest, failed: [...now.failed, { id: item.id, label: item.label, error: res.error ?? "Not saved", at: Date.now() }] });
      }
    }
  } finally {
    flushing = false;
  }
  return { sent, failed };
}

/** Shown when a save was kept on the phone instead of reaching the server. */
export function toastQueued() {
  // Imported lazily so this module stays usable without the toaster.
  void import("sonner").then(({ toast }) =>
    toast.info("No internet. Saved on this phone; it will sync automatically when you are back online.", { duration: 8000 }),
  );
}
