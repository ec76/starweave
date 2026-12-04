import "server-only";
import { sqlFailureMessage } from "./database";
import { ArticleInputError } from "./public-articles";

export function articleJson(value: unknown, status = 200): Response {
  return Response.json(value, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}
export function articleFailure(error: unknown): Response {
  if (error instanceof ArticleInputError)
    return articleJson({ error: "Invalid article request." }, 400);
  console.error(sqlFailureMessage(error));
  return articleJson(
    { error: "Published articles are temporarily unavailable." },
    503,
  );
}
