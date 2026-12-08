"use client";
import { csrfToken } from "./csrf-token";

export type AdminActionResult =
  | { error: string; status?: number; field?: string }
  | { body: Record<string, unknown> };

/**
 * Posts one form action to an admin API with a freshly issued CSRF token, so
 * another form or tab cannot have replaced the cookie. Resolves to the
 * response body, or to the error message (and the field it belongs to).
 */
export async function sendAdminAction(
  url: string,
  fields: Record<string, string>,
  fallback: string,
): Promise<AdminActionResult> {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) form.set(key, value);
  try {
    form.set("csrfToken", await csrfToken({ fresh: true }));
    const response = await fetch(url, {
      method: "POST",
      body: form,
      credentials: "same-origin",
    });
    const body = await response.json().catch(() => ({}));
    if (response.ok) return { body };
    return {
      error: typeof body.error === "string" ? body.error : fallback,
      status: response.status,
      ...(typeof body.field === "string" ? { field: body.field } : {}),
    };
  } catch {
    return { error: fallback };
  }
}
