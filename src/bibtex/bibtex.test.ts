import { describe, expect, it } from "vitest";
import type { Paper } from "../paper.ts";
import { toBibtex } from "./bibtex.ts";

const attention: Paper = {
  arxivId: "1706.03762",
  title: "Attention Is All You Need",
  authors: ["Ashish Vaswani", "Noam Shazeer"],
  abstract: null,
  posted: { year: 2017, month: 6 },
  citations: 3,
  retracted: false,
};

const entry = (part: Partial<Paper>) => toBibtex([{ ...attention, ...part }]);
const value = (bibtex: string, field: string) =>
  new RegExp(`^  ${field} = \\{(.*)\\},?$`, "m").exec(bibtex)?.[1];
const keys = (bibtex: string) => [...bibtex.matchAll(/^@misc\{(.*),$/gm)].map((match) => match[1]);

describe("toBibtex", () => {
  it("writes a complete entry", () => {
    expect(toBibtex([attention])).toBe(`@misc{vaswani2017attention,
  title = {Attention Is All You Need},
  author = {Ashish Vaswani and Noam Shazeer},
  year = {2017},
  eprint = {1706.03762},
  archivePrefix = {arXiv},
  url = {https://arxiv.org/abs/1706.03762}
}
`);
  });

  it("separates entries with a blank line, and writes nothing for no papers", () => {
    expect(toBibtex([attention, { ...attention, title: "Other" }])).toContain("}\n\n@misc{");
    expect(toBibtex([])).toBe("");
  });

  it.each([
    ["Q&A: 50% of #1_a", String.raw`Q\&A: 50\% of \#1\_a`],
    [String.raw`The $\ell_\infty$ norm & $x^{2}$`, String.raw`The $\ell_\infty$ norm \& $x^{2}$`],
    [String.raw`On $$a_1$$ & b`, String.raw`On $$a_1$$ \& b`],
    ["Costs $5 today", String.raw`Costs \$5 today`],
    [String.raw`Already \& escaped`, String.raw`Already \& escaped`],
    [String.raw`Schr\"odinger, Poincar\'{e}`, String.raw`Schr\"odinger, Poincar\'{e}`],
    [String.raw`Pe\~na, r\^ole, \=a \.z`, String.raw`Pe\~na, r\^ole, \=a \.z`],
    ["\\`a la carte", "\\`a la carte"],
    [String.raw`Uses \alpha and a\1`, String.raw`Uses \alpha and a\textbackslash{}1`],
    ["a ~ b ^ c", String.raw`a \textasciitilde{} b \textasciicircum{} c`],
    ["Open { brace", "Open  brace"],
    ["Close } brace", "Close  brace"],
    ["Broken $x^{2$ math", "Broken $x^2$ math"],
    ["{BERT} explained", "{BERT} explained"],
  ])("escapes the title %j", (title, escaped) => {
    expect(value(entry({ title }), "title")).toBe(escaped);
  });

  it("gives every entry its own key", () => {
    const smith = { ...attention, authors: ["Jo Smith"], title: "Graphs" };
    expect(keys(toBibtex([smith, smith, smith]))).toEqual([
      "smith2017graphs",
      "smith2017graphsa",
      "smith2017graphsb",
    ]);
  });

  it("never reuses a key that a title already produced", () => {
    const smith = { ...attention, authors: ["Jo Smith"] };
    const titles = ["Graph", "Graph", "Grapha"];
    const all = keys(toBibtex(titles.map((title) => ({ ...smith, title }))));
    expect(new Set(all).size).toBe(3);
  });

  it("keeps keys unique beyond the alphabet", () => {
    const all = keys(toBibtex(Array.from({ length: 60 }, () => attention)));
    expect(new Set(all).size).toBe(60);
    expect(all.every((key) => /^[a-z0-9]+$/.test(key ?? ""))).toBe(true);
  });

  it.each([
    [{ authors: ["Erdős, Paul"], title: "On the Primes" }, "erdos2017primes"],
    [{ authors: ["Łukasz Kaiser"], title: "One Model" }, "kaiser2017one"],
    [{ authors: ["Jo Øster"], title: "The" }, "oster2017the"],
    [{ authors: [], title: "$x$" }, "anonymous2017x"],
    [{ authors: ["王伟"], title: "数学" }, "anonymous2017"],
  ])("builds a key from %j", (part, key) => {
    expect(keys(entry(part))).toEqual([key]);
  });

  it("omits missing authors", () => {
    expect(entry({ authors: [] })).not.toContain("author");
  });

  it("protects an author whose name contains and", () => {
    const authors = ["Ada Lovelace", "Research and Development Group", "R & D"];
    expect(value(entry({ authors }), "author")).toBe(
      String.raw`Ada Lovelace and {Research and Development Group} and R \& D`,
    );
  });
});
