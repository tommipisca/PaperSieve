import { describe, expect, it } from "vitest";
import { abstractPageUrl, isPaper, parseArxivId, pdfUrl, postedFromId } from "./paper.ts";

describe("parseArxivId", () => {
  it.each([
    ["http://arxiv.org/abs/1706.03762", "1706.03762"],
    ["https://arxiv.org/pdf/1706.03762v5.pdf", "1706.03762"],
    ["https://arxiv.org/abs/hep-th/9901001v2", "hep-th/9901001"],
    ["https://arxiv.org/abs/math.GT/0309136", "math.GT/0309136"],
    ["https://example.org/abs/1706.03762", null],
    ["https://example.org/arxiv.org/abs/1706.03762", null],
    ["https://arxiv.org/abs/../../evil", null],
    ["https://arxiv.org/abs/1713.03762", null],
    ["not a link", null],
  ])("parses %s", (url, id) => {
    expect(parseArxivId(url)).toBe(id);
  });
});

describe("postedFromId", () => {
  it.each([
    ["1706.03762", { year: 2017, month: 6 }],
    ["0704.0001", { year: 2007, month: 4 }],
    ["hep-th/9901001", { year: 1999, month: 1 }],
    ["math.GT/0309136", { year: 2003, month: 9 }],
  ])("dates %s", (id, posted) => {
    expect(postedFromId(id)).toEqual(posted);
  });
});

it("links to arXiv by ID", () => {
  expect(abstractPageUrl("hep-th/9901001")).toBe("https://arxiv.org/abs/hep-th/9901001");
  expect(pdfUrl("1706.03762")).toBe("https://arxiv.org/pdf/1706.03762");
});

describe("isPaper", () => {
  const paper = {
    arxivId: "1706.03762",
    title: "Attention Is All You Need",
    authors: ["Ashish Vaswani"],
    abstract: null,
    posted: { year: 2017, month: 6 },
    citations: 3,
    retracted: false,
  };

  it("accepts a paper read back from storage", () => {
    expect(isPaper(JSON.parse(JSON.stringify(paper)))).toBe(true);
    expect(isPaper({ ...paper, abstract: "Text" })).toBe(true);
  });

  it.each([
    [{ arxivId: "javascript:alert(1)" }],
    [{ title: 1 }],
    [{ authors: "Ashish Vaswani" }],
    [{ authors: [null] }],
    [{ abstract: 5 }],
    [{ posted: null }],
    [{ posted: { year: "2017", month: 6 } }],
    [{ citations: "3" }],
    [{ retracted: undefined }],
  ])("rejects a paper with %j", (damage) => {
    expect(isPaper({ ...paper, ...damage })).toBe(false);
  });

  it.each([null, "paper", []])("rejects %j", (value) => {
    expect(isPaper(value)).toBe(false);
  });
});
