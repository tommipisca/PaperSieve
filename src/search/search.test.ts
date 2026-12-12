import { describe, expect, it } from "vitest";
import { effectiveSort, isRunnable, readSearch, writeSearch, type Search } from "./search.ts";

const blank: Search = { query: "", author: "", field: null, sort: "relevance", page: 1 };
const read = (address: string) => readSearch(new URLSearchParams(address));

describe("the search in the address", () => {
  it("leaves defaults out", () => {
    expect(writeSearch({ ...blank, query: "prime gaps" }).toString()).toBe("q=prime+gaps");
  });

  it("reads back what it wrote", () => {
    const search: Search = {
      query: "C*-algebras & more",
      author: "Erdős",
      field: "17",
      sort: "cited",
      page: 3,
    };
    const address = writeSearch(search).toString();
    expect(address).toContain("field=17&sort=cited&page=3");
    expect(read(address)).toEqual(search);
  });

  it.each([
    ["field=999", blank],
    ["sort=foo", blank],
    ["page=-2", blank],
    ["page=abc", blank],
    ["page=1.5", blank],
    ["page=9999", { ...blank, page: 400 }],
  ])("repairs %s", (address, search) => {
    expect(read(address)).toEqual(search);
  });

  it("trims, collapses and limits text", () => {
    expect(read("q=++prime++%0A+gaps+&author=+Tao+")).toEqual({
      ...blank,
      query: "prime gaps",
      author: "Tao",
    });
    expect(read(`q=${"x".repeat(5000)}`).query).toHaveLength(300);
  });
});

describe("isRunnable", () => {
  it.each([
    [{}, false],
    [{ query: "graph" }, true],
    [{ author: "Tao" }, true],
    [{ query: "*" }, false],
    [{ author: ",|" }, false],
    [{ field: "17" }, false],
  ])("given %j is %s", (part, runnable) => {
    expect(isRunnable({ ...blank, ...part })).toBe(runnable);
  });
});

describe("effectiveSort", () => {
  it("orders by citations when there is only an author", () => {
    expect(effectiveSort({ ...blank, author: "Tao" })).toBe("cited");
    expect(effectiveSort({ ...blank, author: "Tao", sort: "newest" })).toBe("newest");
    expect(effectiveSort({ ...blank, author: "Tao", query: "primes" })).toBe("relevance");
  });
});
