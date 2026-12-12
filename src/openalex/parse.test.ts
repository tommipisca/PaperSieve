import { describe, expect, it } from "vitest";
import attention from "../../tests/fixtures/attention.json";
import { parseResponse } from "./parse.ts";

/** A complete OpenAlex work, so each test states only what it is about. */
function work(overrides: Record<string, unknown> = {}) {
  return {
    title: "A paper",
    authorships: [{ author: { display_name: "Ada Lovelace" }, raw_author_name: "Ada Lovelace" }],
    abstract_inverted_index: { Text: [0] },
    cited_by_count: 1,
    locations: [{ landing_page_url: "http://arxiv.org/abs/2001.00001" }],
    is_retracted: false,
    ...overrides,
  };
}

function parse(...works: unknown[]) {
  return parseResponse({ meta: { count: works.length }, results: works }).papers;
}

const author = (raw: string | null, display = "Display Name") => ({
  author: { display_name: display },
  raw_author_name: raw,
});

describe("parseResponse", () => {
  it("reads a recorded response", () => {
    const { total, papers } = parseResponse(attention);

    expect(total).toBe(231021);
    expect(papers).toHaveLength(6);
    expect(papers[0]).toMatchObject({
      arxivId: "1706.03762",
      title: "Attention Is All You Need",
      posted: { year: 2017, month: 6 },
      retracted: false,
    });
    expect(papers[0]?.authors.slice(0, 3)).toEqual([
      "Ashish Vaswani",
      "Noam Shazeer",
      "Niki Parmar",
    ]);
    expect(papers[0]?.abstract).toMatch(/^The dominant sequence transduction models/);
  });

  it("rebuilds an abstract from its word index", () => {
    const index = { deep: [1], We: [0], nets: [2, 4], and: [3] };
    expect(parse(work({ abstract_inverted_index: index }))[0]?.abstract).toBe(
      "We deep nets and nets",
    );
  });

  it.each([null, {}, undefined])("has no abstract when the index is %s", (index) => {
    expect(parse(work({ abstract_inverted_index: index }))[0]?.abstract).toBeNull();
  });

  it("finds the arXiv copy among other locations", () => {
    const locations = [
      { landing_page_url: "https://doi.org/10.1/x" },
      { landing_page_url: null },
      { landing_page_url: "https://arxiv.org/abs/1207.7214v2" },
    ];
    expect(parse(work({ locations }))[0]?.arxivId).toBe("1207.7214");
  });

  it("drops works without an arXiv ID or a title", () => {
    const elsewhere = work({ locations: [{ landing_page_url: "https://doi.org/10.1/x" }] });
    expect(parse(elsewhere, work({ title: null }), work({ title: " " }))).toEqual([]);
  });

  it("merges works that share an arXiv ID, keeping the higher citation count", () => {
    const papers = parse(
      work({ title: "First", cited_by_count: 2 }),
      work({ title: "Second", cited_by_count: 9 }),
    );
    expect(papers).toHaveLength(1);
    expect(papers[0]).toMatchObject({ title: "First", citations: 9 });
  });

  it.each([
    ["<i>E. coli</i> &amp; friends", "E. coli & friends"],
    ["if a < b and c > d", "if a < b and c > d"],
    ["H<sub>2</sub>O\n  and  <jats:italic>x</jats:italic>", "H2O and x"],
    ["Caf&#233; &#xe9;", "Café é"],
    ["literal &amp;lt;i&amp;gt;", "literal &lt;i&gt;"],
    ["&lt;i&gt;E. coli&lt;/i&gt; in 1 &lt; 2", "E. coli in 1 < 2"],
    [
      'Search for <mml:math xmlns:mml="http://www.w3.org/1998/Math/MathML" display="inline"><mml:mi>B</mml:mi><mml:mo>→</mml:mo><mml:mi>K</mml:mi></mml:math> decays',
      "Search for B→K decays",
    ],
    ["<inline-formula><tex-math>$x$</tex-math></inline-formula> <span class='a'>y</span>", "$x$ y"],
    ["One<br/>two&nbsp;three&apos;s", "One two three's"],
    ["<p>First.</p><p>Second</p>", "First. Second"],
  ])("cleans the title %j", (title, clean) => {
    expect(parse(work({ title }))[0]?.title).toBe(clean);
  });

  it.each([
    ["Wu, Hongqiu", "Hongqiu Wu"],
    ["Ashish Vaswani", "Ashish Vaswani"],
    ["King, Jr.", "King, Jr."],
    [null, "Display Name"],
  ])("writes the author %j as printed, given name first", (raw, name) => {
    expect(parse(work({ authorships: [author(raw)] }))[0]?.authors).toEqual([name]);
  });

  it.each([[{}], [null], [{ meta: { count: 1 }, results: {} }], [{ results: [] }]])(
    "rejects the malformed response %j",
    (json) => {
      expect(() => parseResponse(json)).toThrow(TypeError);
    },
  );
});
