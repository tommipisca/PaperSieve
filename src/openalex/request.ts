import {
  cleanAuthor,
  cleanQuery,
  effectiveSort,
  PAGE_SIZE,
  type Search,
  type Sort,
} from "../search/search.ts";

const ARXIV_SOURCE = "s4306400194";
const SELECTED_FIELDS =
  "title,authorships,abstract_inverted_index,cited_by_count,locations,is_retracted";

const SORT_ORDERS: Record<Sort, string | null> = {
  // The default order when there is search text.
  relevance: null,
  cited: "cited_by_count:desc",
  newest: "publication_date:desc",
};

export function buildRequestUrl(search: Search, today: Date): URL {
  const query = cleanQuery(search.query);
  const author = cleanAuthor(search.author);
  const sort = effectiveSort(search);

  const filters =
    sort === "newest"
      ? [
          // A journal version carries the journal's date, which brings years-old
          // preprints back to the top, and some of those dates are in the future.
          `primary_location.source.id:${ARXIV_SOURCE}`,
          `to_publication_date:${today.toISOString().slice(0, 10)}`,
        ]
      : [`locations.source.id:${ARXIV_SOURCE}`];
  if (author) filters.push(`raw_author_name.search:${author}`);
  if (search.field) filters.push(`primary_topic.field.id:${search.field}`);

  const url = new URL("https://api.openalex.org/works");
  if (query) url.searchParams.set("search", query);
  url.searchParams.set("filter", filters.join(","));
  const order = SORT_ORDERS[sort];
  if (order) url.searchParams.set("sort", order);
  url.searchParams.set("per_page", String(PAGE_SIZE));
  url.searchParams.set("page", String(search.page));
  url.searchParams.set("select", SELECTED_FIELDS);
  return url;
}
