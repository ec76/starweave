import "server-only";
import { classifyVerificationError } from "../admin/error-classification";

/**
 * Logs why a profile page could not load, so the cause shows in the server
 * logs instead of only the page's generic message. Records the error type,
 * SQL number or driver code and a shortened message; never connection details.
 */
export function logProfileFailure(context: string, error: unknown): void {
  const { sqlNumber, driverCode, classification } =
    classifyVerificationError(error);
  const type =
    error instanceof Error
      ? `${error.name}${"status" in error ? ` ${String(error.status)}` : ""}`
      : typeof error;
  const message =
    error instanceof Error
      ? error.message.replace(/\s+/g, " ").slice(0, 300)
      : "";
  console.error(
    `${context} failed: ${type}` +
      (sqlNumber === null ? "" : ` SQL ${sqlNumber}`) +
      (driverCode ? ` ${driverCode}` : "") +
      ` (${classification}) ${message}`,
  );
}
