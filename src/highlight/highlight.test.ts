import { describe, expect, it } from "vitest";
import { splitMatches } from "./highlight.ts";

describe("splitMatches", () => {
  it.each([
    ["Graphs and graph theory", "graph", ["Graphs", "graph"]],
    ["A smart art of articles", "art", ["art", "articles"]],
    ["AI aids ai", "ai", ["AI", "ai"]],
    ["The Schrödinger equation", "schrodinger", ["Schrödinger"]],
    ["Erdos numbers", "Erdős", ["Erdos"]],
    ["Attention Is All You Need", "attention is all you need", ["Attention", "Need"]],
    ["This is all", "is all", ["is", "all"]],
    ["On $C^*$-algebras", "C*-algebras", ["C", "algebras"]],
    ["x+b(c", "x+b(", ["x", "b"]],
    ["Nothing here", "quark", []],
    ["No query", "", []],
    ["Only symbols", "*+(", []],
    ["", "graph", []],
  ])("in %j, %j marks %j", (text, query, marked) => {
    const parts = splitMatches(text, query);
    expect(parts.filter((part) => part.match).map((part) => part.text)).toEqual(marked);
    expect(parts.map((part) => part.text).join("")).toBe(text);
  });

  it("returns unmatched text as a single part", () => {
    expect(splitMatches("No match here", "quark")).toEqual([
      { text: "No match here", match: false },
    ]);
  });
});
