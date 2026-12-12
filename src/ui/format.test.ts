import { describe, expect, it } from "vitest";
import {
  formatAuthors,
  formatCitations,
  formatCount,
  formatLimitReset,
  formatPosted,
} from "./format.ts";

it.each([
  [[], "Unknown authors"],
  [["A"], "A"],
  [["A", "B"], "A and B"],
  [["A", "B", "C"], "A, B and C"],
  [["A", "B", "C", "D"], "A, B, C and 1 other"],
  [["A", "B", "C", "D", "E", "F", "G", "H"], "A, B, C and 5 others"],
])("lists the authors %j", (authors, text) => {
  expect(formatAuthors(authors)).toBe(text);
});

it("names the month a paper was posted", () => {
  expect(formatPosted({ year: 2017, month: 6 })).toBe("Posted June 2017");
  expect(formatPosted({ year: 1999, month: 12 })).toBe("Posted December 1999");
});

it.each([
  [0, "not cited yet"],
  [1, "cited once"],
  [131834, "cited 131,834 times"],
])("describes %i citations", (count, text) => {
  expect(formatCitations(count)).toBe(text);
});

it("counts papers", () => {
  expect(formatCount(1)).toBe("1 paper");
  expect(formatCount(231021)).toBe("231,021 papers");
});

describe("formatLimitReset", () => {
  it.each([
    ["2026-12-12T10:00:00Z", "Europe/Rome", "01:00"],
    ["2026-07-12T10:00:00Z", "Europe/Rome", "02:00"],
    ["2026-12-12T23:59:59Z", "UTC", "00:00"],
    ["2026-12-31T10:00:00Z", "Asia/Kolkata", "05:30"],
  ])("at %s in %s is %s", (now, timeZone, time) => {
    expect(formatLimitReset(new Date(now), timeZone)).toBe(time);
  });
});
