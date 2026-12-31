import { describe, expect, it } from "vitest";
import { growth, lastMonths, monthKey } from "../src/services/stats.js";

describe("months", () => {
  it("runs across a new year without repeating a month", () => {
    const months = lastMonths(12, new Date("2027-01-15T00:00:00Z"));
    expect(months[0]).toBe("2026-02");
    expect(months.at(-1)).toBe("2027-01");
    expect(new Set(months).size).toBe(12);
  });

  it("is right on the 31st", () => {
    expect(lastMonths(3, new Date("2026-12-31T10:00:00Z"))).toEqual([
      "2026-10",
      "2026-11",
      "2026-12",
    ]);
  });

  it("uses Indian time, not the server's", () => {
    // 1 January in India, still 31 December in London.
    expect(monthKey(new Date("2026-12-31T19:00:00Z"))).toBe("2027-01");
  });
});

describe("growth", () => {
  it.each([
    [150, 100, 50],
    [50, 100, -50],
    [100, 100, 0],
    [5, 0, 100],
    [0, 0, 0],
  ])("from %i after %i is %i%%", (now, before, expected) => {
    expect(growth(now, before)).toBe(expected);
  });
});
