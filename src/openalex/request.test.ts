import { describe, expect, it } from "vitest";
import type { Search } from "../search/search.ts";
import { buildRequestUrl } from "./request.ts";

const today = new Date("2026-12-12T10:00:00Z");

function paramsFor(part: Partial<Search>): URLSearchParams {
  const search: Search = { query: "", author: "", field: null, sort: "relevance", page: 1 };
  return buildRequestUrl({ ...search, ...part }, today).searchParams;
}

describe("buildRequestUrl", () => {
  it("combines every part of a search", () => {
    const url = buildRequestUrl(
      { query: "graph", author: "vaswani", field: "17", sort: "cited", page: 2 },
      today,
    );
    expect(url.origin + url.pathname).toBe("https://api.openalex.org/works");
    expect(Object.fromEntries(url.searchParams)).toEqual({
      search: "graph",
      filter:
        "locations.source.id:s4306400194,raw_author_name.search:vaswani,primary_topic.field.id:17",
      sort: "cited_by_count:desc",
      per_page: "25",
      page: "2",
      select: "title,authorships,abstract_inverted_index,cited_by_count,locations,is_retracted",
    });
  });

  it("limits newest to papers whose main version is the preprint", () => {
    const params = paramsFor({ query: "graph", sort: "newest" });
    expect(params.get("filter")).toBe(
      "primary_location.source.id:s4306400194,to_publication_date:2026-12-12",
    );
    expect(params.get("sort")).toBe("publication_date:desc");
  });

  it("leaves relevance to OpenAlex", () => {
    expect(paramsFor({ query: "graph" }).has("sort")).toBe(false);
  });

  it("sends no search text for an author alone", () => {
    const params = paramsFor({ author: "Tao" });
    expect(params.has("search")).toBe(false);
    expect(params.get("sort")).toBe("cited_by_count:desc");
  });

  it.each([
    ["C*-algebras", "C -algebras"],
    ["is attention interpretable?", "is attention interpretable"],
    ["a~b", "a b"],
  ])("removes the wildcards OpenAlex rejects from %s", (query, sent) => {
    expect(paramsFor({ query }).get("search")).toBe(sent);
  });

  it("keeps filter syntax out of the author", () => {
    expect(paramsFor({ author: "a,b|c:d!e" }).get("filter")).toBe(
      "locations.source.id:s4306400194,raw_author_name.search:a b c d e",
    );
  });
});
