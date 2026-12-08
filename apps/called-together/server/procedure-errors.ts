import "server-only";
import sql from "mssql";

/**
 * Turns a stored procedure's THROW number into the caller's error, given the
 * procedure's own message; any other failure is rethrown unchanged.
 */
export function procedureError(
  error: unknown,
  errors: Record<number, (message: string) => Error>,
): never {
  if (error instanceof sql.RequestError && error.number !== undefined) {
    const mapped = errors[error.number];
    if (mapped) throw mapped(error.message);
  }
  throw error;
}
