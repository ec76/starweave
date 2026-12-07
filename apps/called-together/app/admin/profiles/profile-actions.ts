"use client";
import { csrfToken } from "../csrf-token";

/**
 * Posts one profile action with a freshly issued CSRF token; resolves to an
 * error message, or null on success.
 */
export async function postProfileAction(
  fields: Record<string, string>,
  fallback: string,
): Promise<string | null> {
  const result = await sendProfileAction(fields, fallback);
  return "error" in result ? result.error : null;
}

/**
 * Like `postProfileAction`, but resolves to the response body on success,
 * so callers can read ids such as the saved `revisionId`.
 */
export async function sendProfileAction(
  fields: Record<string, string>,
  fallback: string,
): Promise<
  | { error: string; status?: number; field?: "displayName" }
  | { body: Record<string, unknown> }
> {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) form.set(key, value);
  try {
    // A fresh token, so another form or tab cannot have replaced the cookie.
    form.set("csrfToken", await csrfToken({ fresh: true }));
    const response = await fetch("/api/admin/profiles", {
      method: "POST",
      body: form,
      credentials: "same-origin",
    });
    const body = await response.json().catch(() => ({}));
    if (response.ok) return { body };
    return {
      error: typeof body.error === "string" ? body.error : fallback,
      status: response.status,
      // Only the Name field has field errors (a taken name, #85).
      ...(body.field === "displayName" ? { field: "displayName" } : {}),
    };
  } catch {
    return { error: fallback };
  }
}
