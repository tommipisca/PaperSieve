import { FIELDS } from "../openalex/fields.ts";

export type Sort = "relevance" | "cited" | "newest";

export interface Search {
  query: string;
  author: string;
  /** An ID from FIELDS, or null for all fields. */
  field: string | null;
  sort: Sort;
  page: number;
}

export const PAGE_SIZE = 25;
/** OpenAlex serves the first 10,000 results only. */
export const MAX_PAGE = 400;
const MAX_TEXT_LENGTH = 300;

/** Never fails: anything the address gets wrong falls back to its default. */
export function readSearch(params: URLSearchParams): Search {
  const field = params.get("field");
  const sort = params.get("sort");
  return {
    query: tidy(params.get("q")),
    author: tidy(params.get("author")),
    field: FIELDS.some(({ id }) => id === field) ? field : null,
    sort: sort === "cited" || sort === "newest" ? sort : "relevance",
    page: readPage(params.get("page")),
  };
}

export function writeSearch({ query, author, field, sort, page }: Search): URLSearchParams {
  const params = new URLSearchParams();
  if (query) params.set("q", query);
  if (author) params.set("author", author);
  if (field) params.set("field", field);
  if (sort !== "relevance") params.set("sort", sort);
  if (page > 1) params.set("page", String(page));
  return params;
}

/** A field alone is not enough: it would list every paper in it. */
export function isRunnable(search: Search): boolean {
  return cleanQuery(search.query) !== "" || cleanAuthor(search.author) !== "";
}

/** Relevance needs words to compare with, which an author filter does not give. */
export function effectiveSort(search: Search): Sort {
  return search.sort === "relevance" && cleanQuery(search.query) === "" ? "cited" : search.sort;
}

/** Wildcards make OpenAlex reject common searches such as "C*-algebras". */
export function cleanQuery(query: string): string {
  return collapse(query.replace(/[*?~]/g, " "));
}

/** The author goes inside a filter, where these characters are syntax. */
export function cleanAuthor(author: string): string {
  return collapse(author.replace(/[,|:!<>*?~]/g, " "));
}

function readPage(value: string | null): number {
  const page = Number(value);
  return Number.isInteger(page) && page >= 1 ? Math.min(page, MAX_PAGE) : 1;
}

function tidy(value: string | null): string {
  return collapse(value ?? "")
    .slice(0, MAX_TEXT_LENGTH)
    .trim();
}

function collapse(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}
