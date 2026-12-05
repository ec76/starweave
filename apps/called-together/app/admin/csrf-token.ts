"use client";
// One CSRF token per browser page. `/api/auth/csrf` issues a new token on every
// call and overwrites the cookie, so components that fetched their own tokens
// raced: whichever response landed last made the others' tokens stale. Every
// caller now shares one token, renewed before the server's lifetime ends, and
// scripted posts fetch a fresh one immediately before sending.
import { csrfTokenSeconds } from "../../domain/admin-auth";

const lifetimeMs = csrfTokenSeconds * 1000;
/** Renew this long before the server stops accepting the token. */
export const csrfRenewBufferMs = 60_000;
/** Renewal is due this long after the token was issued. */
export const csrfRefreshMs = lifetimeMs - csrfRenewBufferMs;
/** Wait before retrying a failed background renewal. */
export const csrfRetryMs = 15_000;

/** Receives the new token, or null when it expired and could not be renewed. */
type Listener = (token: string | null) => void;
let current: { token: string; issuedAt: number } | null = null;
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
function notify(token: string | null) {
  for (const listener of listeners) listener(token);
}
function expired() {
  return !current || Date.now() - current.issuedAt >= lifetimeMs;
}
function arm(delay: number) {
  if (timer) clearTimeout(timer);
  timer = null;
  if (listeners.size > 0) timer = setTimeout(renew, Math.max(0, delay));
}
/** Schedule from the token's issuance, not from when a component mounted. */
function schedule() {
  arm(current ? current.issuedAt + csrfRefreshMs - Date.now() : 0);
}
function renew() {
  timer = null;
  csrfToken({ fresh: true }).catch(() => {
    // Never leave native forms enabled with a token the server now refuses.
    if (expired() && current) {
      current = null;
      notify(null);
    }
    arm(csrfRetryMs);
  });
}

/**
 * The page's shared token. Concurrent callers share one request. `fresh`
 * fetches a new token (use it right before a scripted post); every subscriber
 * then receives it, so no other form on the page is left holding a stale one.
 */
export function csrfToken({ fresh = false } = {}): Promise<string> {
  if (!fresh && current && Date.now() - current.issuedAt < csrfRefreshMs)
    return Promise.resolve(current.token);
  if (inflight) return inflight;
  inflight = request()
    .then((token) => {
      current = { token, issuedAt: Date.now() };
      notify(token);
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
  if (listeners.size === 1 && current) schedule();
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
