import "server-only";
import { SqlConfigurationError } from "./database";
import { classifyVerificationError } from "./admin/error-classification";
import { ArticleInputError } from "./public-articles";

export function articleJson(value: unknown, status = 200): Response {
  return Response.json(value, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}
function articleSqlFailureCategory(error: unknown): string {
  if (error instanceof SqlConfigurationError)
    return "invalid SQL configuration";
  const { sqlNumber, driverCode } = classifyVerificationError(error);
  if (sqlNumber === 40613) return "database resuming";
  if (driverCode === "ETIMEOUT") return "connection or query timed out";
  if (driverCode === "ELOGIN" || sqlNumber === 18456) return "login failed";
  if (driverCode === "ESOCKET") return "network or TLS failure";
  return "SQL operation failed";
}

export function articleFailure(error: unknown): Response {
  if (error instanceof ArticleInputError)
    return articleJson({ error: "Invalid article request." }, 400);
  console.error(
    `Published articles query failed: ${articleSqlFailureCategory(error)}`,
  );
  return articleJson(
    { error: "Published articles are temporarily unavailable." },
    503,
  );
}
