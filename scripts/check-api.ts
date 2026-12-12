// Asks the real OpenAlex API whether the reference search still works.
// Run by hand: automated tests use recorded responses and never spend a search.
import { createClient } from "../src/openalex/client.ts";
import { readSearch } from "../src/search/search.ts";

const REFERENCE_ID = "1706.03762";

const search = readSearch(new URLSearchParams({ q: "attention is all you need" }));
const { papers } = await createClient().search(search, new AbortController().signal);
const ids = papers.map((paper) => paper.arxivId);

if (ids[0] === REFERENCE_ID) {
  console.log(`OK ${REFERENCE_ID} is first`);
} else {
  console.error(`Expected ${REFERENCE_ID} first, received: ${ids.join(", ") || "no papers"}`);
  process.exitCode = 1;
}
