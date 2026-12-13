import { describe, expect, it } from "vitest";
import { formatDateRange } from "./formatting";

describe("formatDateRange", () => {
  // Node and browsers ship different ICU data: one puts thin or narrow
  // no-break spaces around the dash, the other plain ones. Plain spaces keep
  // the server-rendered text equal to the browser's, so hydration matches.
  it("uses plain spaces around the dash", () => {
    expect(formatDateRange("2019-07-08", "2019-07-12")).toBe(
      "July 8 – 12, 2019",
    );
  });
});
