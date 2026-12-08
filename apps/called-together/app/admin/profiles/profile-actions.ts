"use client";
import { sendAdminAction } from "../admin-action";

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
  const result = await sendAdminAction("/api/admin/profiles", fields, fallback);
  if (!("error" in result)) return result;
  // Only the Name field has field errors (a taken name, #85).
  const { field, ...rest } = result;
  return field === "displayName" ? { ...rest, field } : rest;
}
