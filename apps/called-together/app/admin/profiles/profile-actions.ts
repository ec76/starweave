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
    if (response.ok) return null;
    const result = await response.json().catch(() => ({}));
    return typeof result.error === "string" ? result.error : fallback;
  } catch {
    return fallback;
  }
}
