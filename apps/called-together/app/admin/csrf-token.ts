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
/** Abandon a token request after this long, so renewal can retry. */
export const csrfRequestTimeoutMs = 10_000;
/**
 * The server starts the token's lifetime before responding and rounds it down
 * to a whole second, so the client's clock starts when the request is sent,
 * less this allowance.
 */
export const csrfIssueAllowanceMs = 1_000;

/** Receives the new token, or null when it expired and could not be renewed. */
type Listener = (token: string | null) => void;
/** `issuedAt` is a conservative estimate: never later than the server's. */
let current: { token: string; issuedAt: number } | null = null;
let inflight: Promise<string> | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;
let expiryTimer: ReturnType<typeof setTimeout> | null = null;
const listeners = new Set<Listener>();

async function request(): Promise<string> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), csrfRequestTimeoutMs);
  try {
    return await requestWith(controller.signal);
  } finally {
    clearTimeout(timeout);
  }
}
async function requestWith(signal: AbortSignal): Promise<string> {
  const response = await fetch("/api/auth/csrf", {
    cache: "no-store",
    credentials: "same-origin",
    signal,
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
/** Drop the token once the server stops accepting it. */
function dropIfExpired() {
  if (current && Date.now() - current.issuedAt >= lifetimeMs) {
    current = null;
    notify(null);
  }
}
/** Expiry timer: runs at the deadline whatever renewal is doing. */
function expire() {
  expiryTimer = null;
  dropIfExpired();
}
function armExpiry() {
  if (expiryTimer) clearTimeout(expiryTimer);
  expiryTimer = current
    ? setTimeout(
        expire,
        Math.max(0, current.issuedAt + lifetimeMs - Date.now()),
      )
    : null;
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
  // Failures and timed-out requests retry; expiry is handled by its own timer.
  csrfToken({ fresh: true }).catch(() => arm(csrfRetryMs));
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
  const requestedAt = Date.now();
  inflight = request()
    .then((token) => {
      current = { token, issuedAt: requestedAt - csrfIssueAllowanceMs };
      notify(token);
      schedule();
      armExpiry();
      return token;
    })
    .finally(() => {
      inflight = null;
    });
  return inflight;
}

export function subscribeCsrf(listener: Listener) {
  listeners.add(listener);
  dropIfExpired();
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
  if (expiryTimer) clearTimeout(expiryTimer);
  expiryTimer = null;
  listeners.clear();
}
