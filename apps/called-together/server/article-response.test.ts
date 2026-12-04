import { expect, it, vi } from "vitest";
import { articleFailure } from "./article-response";
import { ArticleInputError } from "./public-articles";

vi.mock("server-only", () => ({}));

it.each([
  [{ code: "ELOGIN" }, "login failed"],
  [{ code: "ELOGIN", originalError: { number: 40613 } }, "database resuming"],
])(
  "logs only a fixed category and preserves the generic public response (%j)",
  async (details, category) => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const error = Object.assign(new Error("private driver details"), details);
      const response = articleFailure(error);
      expect(response.status).toBe(503);
      expect(await response.json()).toEqual({
        error: "Published articles are temporarily unavailable.",
      });
      expect(log.mock.calls).toEqual([
        [`Published articles query failed: ${category}`],
      ]);
      expect(articleFailure(new ArticleInputError()).status).toBe(400);
      expect(log).toHaveBeenCalledTimes(1);
    } finally {
      log.mockRestore();
    }
  },
);
