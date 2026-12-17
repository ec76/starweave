import { describe, expect, it } from "vitest";
import { shuffledOrder } from "./quote-order";

/** A repeatable stand-in for Math.random. */
function seeded(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
}

describe("shuffledOrder", () => {
  it("shows every item exactly once", () => {
    for (let seed = 1; seed <= 20; seed += 1) {
      expect([...shuffledOrder(7, seeded(seed))].sort()).toEqual([
        0, 1, 2, 3, 4, 5, 6,
      ]);
    }
  });

  it("does not start a new round with the item the last one ended on", () => {
    for (let seed = 1; seed <= 50; seed += 1) {
      expect(shuffledOrder(3, seeded(seed), 2)[0]).not.toBe(2);
    }
  });
});
