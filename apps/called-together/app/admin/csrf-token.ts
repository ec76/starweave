"use client";
// One CSRF token per browser page. `/api/auth/csrf` issues a new token on every
// call and overwrites the cookie, so components that fetched their own tokens
// raced: whichever response landed last made the others' tokens stale. Every
// caller now shares one token, refreshed before the cookie's 5-minute lifetime
// ends, and scripted posts fetch a fresh one immediately before sending.

/** Refresh before the cookie (`flowSeconds` = 300s) expires. */
export const csrfRefreshMs = 240_000;

type Listener = (token: string) => void;
let current: { token: string; at: number } | null = null;
let inflight: Promise<string> | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;
const listeners = new Set<Listener>();

async function request(): Promise<string> {
  const response = await fetch("/api/auth/csrf", {
    cache: "no-store",
    credentials: "same-origin",
  });
  if (!response.ok) throw new Error("CSRF token unavailable.");
  const data: unknown = await response.json();
  if (
    !data ||
    typeof data !== "object" ||
    !("csrfToken" in data) ||
    typeof data.csrfToken !== "string" ||
    !/^[A-Za-z0-9_-]{43}$/.test(data.csrfToken)
  )
    throw new Error("CSRF token unavailable.");
  return data.csrfToken;
}

function schedule() {
  if (timer) clearTimeout(timer);
  timer = null;
  // Keep native forms (sign-out, account management) valid while open.
  if (listeners.size > 0)
    timer = setTimeout(() => {
      void csrfToken({ fresh: true }).catch(() => {});
    }, csrfRefreshMs);
}

/**
 * The page's shared token. Concurrent callers share one request. `fresh`
 * fetches a new token (use it right before a scripted post); every subscriber
 * then receives it, so no other form on the page is left holding a stale one.
 */
export function csrfToken({ fresh = false } = {}): Promise<string> {
  if (!fresh && current && Date.now() - current.at < csrfRefreshMs)
    return Promise.resolve(current.token);
  if (inflight) return inflight;
  inflight = request()
    .then((token) => {
      current = { token, at: Date.now() };
      for (const listener of listeners) listener(token);
      schedule();
      return token;
    })
    .finally(() => {
      inflight = null;
    });
  return inflight;
}

export function subscribeCsrf(listener: Listener) {
  listeners.add(listener);
  schedule();
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && timer) {
      clearTimeout(timer);
      timer = null;
    }
  };
}

/** Test isolation only. */
export function resetCsrfForTests() {
  current = null;
  inflight = null;
  if (timer) clearTimeout(timer);
  timer = null;
  listeners.clear();
}
