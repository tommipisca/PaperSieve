# Static Site and Sieve Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the Flask app with a static PaperSieve on GitHub Pages where visitors search arXiv papers through OpenAlex, keep or let go each one, and export the kept ones to BibTeX.

**Architecture:** Two HTML pages built by Vite. DOM-free TypeScript modules (`openalex`, `search`, `sieve`, `bibtex`, `highlight`) hold all logic and are unit tested; `ui` renders their data and handles events. State lives in the address (the search), `sessionStorage` (cached results) and `localStorage` (kept and let-go papers, personal key).

**Tech Stack:** TypeScript 6.0, Vite 8, Vitest 5 with jsdom, Playwright 1.66 with axe, ESLint 10 with typescript-eslint 8, Prettier 3, GitHub Actions.

**Spec:** `docs/superpowers/specs/2026-12-12-static-redesign-design.md`. Read it with this plan: it holds the exact interface copy, colors and accessibility rules.

## Global Constraints

- Branch `feat/static-redesign`. Never push, merge, tag remotely or change GitHub settings; those steps belong to the owner.
- Every commit step stages that task's files first. Commits use the configured Git identity, follow Conventional Commits, and have no co-author or tool attribution.
- Code, comments, interface and documentation are in English. Comments explain why, not what.
- TypeScript strict mode, no `any`. Pin `typescript` to `~6.0.3`: typescript-eslint 8.75 does not support 7.
- Node 24 or newer. Local imports include the `.ts` extension, so Node can run scripts directly.
- No UI framework and no runtime dependency other than the two Fontsource packages.
- Text from the API reaches the DOM only as text nodes. `innerHTML` and similar sinks are banned by lint.
- Storage keys start with `papersieve:`. The site is served from `/PaperSieve/`.
- Gold `#f2b705` marks only kept papers and the Search button.
- Interface text: sentence case, plain verbs, no exclamation marks. The actions are Keep / Kept, Let go and Undo.
- Automated tests never call OpenAlex. A personal key is never committed, logged or put in an address.
- Use Baseline widely available features freely; guard anything newer.

## Review Focus

1. A query containing `*`, such as `C*-algebras`, makes OpenAlex answer 400: the visitor gets normal results. (Task 3)
2. PaperSieve open in two tabs: keeping a paper in one never erases what the other kept. (Task 5)
3. Let go pressed by mistake on a kept paper: Undo puts it back among the kept papers, in its old position. (Task 5)
4. Titles carrying publisher markup (`<i>E. coli</i>`, `&amp;`) read as clean text, while `a < b` stays intact. (Task 2)
5. A second search submitted while the first is slow: the first answer never replaces the second. (Task 9)

## File Structure

```
index.html  kept.html           page shells
public/favicon.svg
src/paper.ts                    Paper type, arXiv ID parsing, links
src/openalex/fields.ts          the 11 field filters
src/openalex/request.ts         Search -> request URL
src/openalex/parse.ts           response -> SearchResult
src/openalex/client.ts          fetch, errors, cache
src/openalex/api-key.ts         personal key storage
src/search/search.ts            Search <-> address
src/sieve/sieve.ts              kept and let-go state
src/bibtex/bibtex.ts            Paper[] -> .bib text
src/highlight/highlight.ts      text -> matched and unmatched parts
src/ui/dom.ts                   element helper
src/ui/format.ts                authors, dates, counts, reset time
src/ui/announce.ts              live region
src/ui/paper-item.ts            one paper
src/ui/sieve-strip.ts           holes and their text summary
src/ui/kept-tray.ts             tray and header count
src/ui/export.ts                .bib download
src/ui/messages.ts              empty and error states
src/ui/key-form.ts              personal key form
src/ui/search-page.ts  kept-page.ts   page controllers and entry points
src/styles/tokens.css base.css layout.css paper.css
scripts/check-api.ts            live check, run by hand
tests/fixtures/                 recorded responses
tests/e2e/                      Playwright tests
.github/workflows/site.yml      checks and deploy
```

Unit tests sit next to their module as `*.test.ts`.

---

### Task 1: Replace Flask with the web toolchain

**Files:**
- Delete: `app/`, `run.py`, `requirements.txt`, `test_arxiv.py`, `Dockerfile`, `compose.yaml`, `.dockerignore`
- Create: `package.json`, `package-lock.json`, `tsconfig.json`, `vite.config.ts`, `playwright.config.ts`, `eslint.config.js`, `.prettierrc.json`, `.prettierignore`, `.gitattributes`, `.nvmrc`, `index.html`, `kept.html`, `public/favicon.svg`, `src/ui/search-page.ts`, `src/ui/kept-page.ts`
- Modify: `.gitignore`
- Test: `tests/e2e/shell.spec.ts`

**Interfaces:**
- Produces: npm scripts `dev`, `build`, `preview`, `lint`, `format`, `format:check`, `typecheck`, `test`, `test:e2e`, `check:api`, and `check` (format check, lint, typecheck, test, build).

- [ ] **Step 1: Tag the Flask version locally, then remove it**

```bash
git tag v1-flask aefbf47
git rm -r -q app run.py requirements.txt test_arxiv.py Dockerfile compose.yaml .dockerignore
```

Leave the untracked `.venv/` and `instance/` folders alone, and keep their `.gitignore` entries. Add `node_modules/`, `dist/`, `playwright-report/`, `test-results/`.

- [ ] **Step 2: Install the tools**

```bash
npm install -D vite@^8.4 typescript@~6.0.3 vitest@^5.1 jsdom@^31 @playwright/test@^1.66 @axe-core/playwright@^4.14 eslint@^10.17 @eslint/js@^10 typescript-eslint@^8.75 prettier@^3.10 @types/node@^24
npm install @fontsource-variable/bricolage-grotesque@^5.3 @fontsource-variable/stix-two-text@^5.3
npx playwright install chromium firefox webkit
```

- [ ] **Step 3: Configure them**

- `tsconfig.json`: `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `allowImportingTsExtensions`, `erasableSyntaxOnly`, `verbatimModuleSyntax`, `noEmit`, `module: "preserve"`, libs `ES2024`, `DOM`, `DOM.Iterable`.
- `vite.config.ts`: `base: "/PaperSieve/"`, inputs `index.html` and `kept.html`, `assetsInlineLimit: 0` so fonts satisfy `font-src 'self'`, Vitest with `jsdom` and `include: ["src/**/*.test.ts"]`. Add a plugin with `apply: "build"` that inserts the policy below as the first `<meta>` after the charset. It is build-only because Vite's dev server injects inline styles.
- `eslint.config.js`: `strictTypeChecked` rules, plus `no-restricted-properties` or `no-restricted-syntax` bans on `innerHTML`, `outerHTML`, `insertAdjacentHTML` and `document.write`.
- `playwright.config.ts`: `webServer` runs `npm run build && npm run preview`, so the tests see the real policy and base path. Projects: chromium, firefox, webkit.
- `.gitattributes`: `* text=auto eol=lf`. `.prettierignore`: `docs/`, `dist/`, `tests/fixtures/`. `.nvmrc`: `24`.

```
default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self'; connect-src https://api.openalex.org; base-uri 'none'; form-action 'self'
```

- [ ] **Step 4: Write the failing shell test**

```ts
for (const path of ["index.html", "kept.html"]) {
  test(`${path} loads cleanly under the security policy`, async ({ page }) => {
    const problems: string[] = [];
    page.on("console", (m) => m.type() === "error" && problems.push(m.text()));
    page.on("pageerror", (e) => problems.push(e.message));
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.locator("meta[http-equiv='Content-Security-Policy']")).toHaveCount(1);
    expect(problems).toEqual([]);
  });
}
```

Run: `npm run test:e2e -- --project=chromium`. Expected: FAIL, no `h1`.

- [ ] **Step 5: Create the two page shells**

`lang="en"`, viewport, description, `<meta name="color-scheme" content="light dark">`, favicon link, one `h1` ("Search arXiv papers" and "Kept papers"), and a module script per page. The favicon is a deep-water square with three holes, one of them gold. `index.html` has the spec's `<noscript>` message linking to `https://arxiv.org/search/`.

- [ ] **Step 6: Verify and commit**

Run: `npm run check && npm run test:e2e -- --project=chromium`. Expected: all pass.

```bash
git add -A && git commit -m "feat!: replace the Flask app with a static site toolchain"
```

---

### Task 2: Papers and OpenAlex responses

**Files:**
- Create: `src/paper.ts`, `src/openalex/parse.ts`, `tests/fixtures/attention.json`
- Test: `src/paper.test.ts`, `src/openalex/parse.test.ts`

**Interfaces:**
- Produces:

```ts
// src/paper.ts
export interface Paper { arxivId: string; title: string; authors: string[]; abstract: string | null; posted: { year: number; month: number }; citations: number; retracted: boolean }
export function parseArxivId(url: string): string | null;
export function postedFromId(arxivId: string): { year: number; month: number };
export function abstractPageUrl(arxivId: string): string; // https://arxiv.org/abs/<id>
export function pdfUrl(arxivId: string): string;          // https://arxiv.org/pdf/<id>
// src/openalex/parse.ts
export interface SearchResult { total: number; papers: Paper[] }
export function parseResponse(json: unknown): SearchResult; // throws TypeError when the shape is wrong
```

- [ ] **Step 1: Record the fixture**

Save the formatted response of this request. Its first result must be 1706.03762.

```
https://api.openalex.org/works?search=attention+is+all+you+need&filter=locations.source.id:s4306400194&per_page=6&page=1&select=title,authorships,abstract_inverted_index,cited_by_count,locations,is_retracted
```

- [ ] **Step 2: Write the failing tests**

```ts
it.each([
  ["http://arxiv.org/abs/1706.03762", "1706.03762"],
  ["https://arxiv.org/pdf/1706.03762v5.pdf", "1706.03762"],
  ["https://arxiv.org/abs/hep-th/9901001v2", "hep-th/9901001"],
  ["https://arxiv.org/abs/math.GT/0309136", "math.GT/0309136"],
  ["https://example.org/abs/1706.03762", null],
  ["https://arxiv.org/abs/../../evil", null],
])("parses %s", (url, id) => expect(parseArxivId(url)).toBe(id));

it.each([
  ["1706.03762", { year: 2017, month: 6 }],
  ["0704.0001", { year: 2007, month: 4 }],
  ["hep-th/9901001", { year: 1999, month: 1 }],
])("dates %s", (id, posted) => expect(postedFromId(id)).toEqual(posted));
```

For `parseResponse`, build small inputs with a `work(overrides)` helper and assert:
  - the fixture's first paper has ID `1706.03762`, year 2017, month 6, and an abstract starting `The dominant sequence transduction models`;
  - `{ deep: [1], We: [0], nets: [2, 4], and: [3] }` becomes `We deep nets and nets`;
  - a null or empty abstract index gives `abstract: null`;
  - a work with no arXiv location is dropped, and so is one with a null title;
  - two works with the same arXiv ID become one, keeping the first with the higher citation count;
  - `<i>E. coli</i> &amp; friends` becomes `E. coli & friends`, and `if a < b and c > d` is unchanged;
  - `{}` and `null` throw `TypeError`.

- [ ] **Step 3: Run them**: `npm test`. Expected: FAIL, modules not found.

- [ ] **Step 4: Implement**

Cleaning applies to titles, author names and abstracts: remove only the tags `i b em strong sub sup scp p jats:*`, decode `&amp; &lt; &gt; &quot; &#39;` and numeric entities, collapse whitespace. Do not use an HTML parser. Two-digit years from 91 up are 19xx.

- [ ] **Step 5: Run and commit**: `npm run check` passes.

```bash
git add -A && git commit -m "feat: read arXiv papers from OpenAlex responses"
```

---

### Task 3: Searches, addresses and request URLs

**Files:**
- Create: `src/openalex/fields.ts`, `src/search/search.ts`, `src/openalex/request.ts`
- Test: `src/search/search.test.ts`, `src/openalex/request.test.ts`

**Interfaces:**
- Produces:

```ts
// fields.ts
export const FIELDS: readonly { id: string; label: string }[];
// search.ts
export type Sort = "relevance" | "cited" | "newest";
export interface Search { query: string; author: string; field: string | null; sort: Sort; page: number }
export const PAGE_SIZE = 25;
export const MAX_PAGE = 400;
export function readSearch(params: URLSearchParams): Search;
export function writeSearch(search: Search): URLSearchParams;
export function isRunnable(search: Search): boolean;
export function effectiveSort(search: Search): Sort;
// request.ts
export function buildRequestUrl(search: Search, today: Date): URL;
```

Field IDs and labels, in this order: 31 Physics and Astronomy, 17 Computer Science, 26 Mathematics, 22 Engineering, 25 Materials Science, 20 Economics, 33 Social Sciences, 18 Decision Sciences, 13 Biochemistry and Molecular Biology, 19 Earth Sciences, 27 Medicine.

- [ ] **Step 1: Write the failing tests**

`search.test.ts`:
  - `writeSearch` omits defaults: query `prime gaps` alone gives `q=prime+gaps`;
  - reading what was written returns an equal `Search`, with `q`, `author`, `field=17`, `sort=cited`, `page=3` all set;
  - unknown `field=999`, `sort=foo`, `page=-2`, `page=abc` fall back to `null`, `relevance`, `1`, `1`; `page=9999` becomes 400;
  - query and author are trimmed, have their whitespace collapsed, and are cut to 300 characters;
  - `isRunnable` is false for blank query and author, true for either one;
  - `effectiveSort` turns `relevance` into `cited` when only an author is given.

`request.test.ts`, with `today = new Date("2026-12-12T10:00:00Z")`:

```ts
const url = buildRequestUrl({ query: "graph", author: "vaswani", field: "17", sort: "cited", page: 2 }, today);
expect(url.origin + url.pathname).toBe("https://api.openalex.org/works");
expect(url.searchParams.get("search")).toBe("graph");
expect(url.searchParams.get("filter")).toBe(
  "locations.source.id:s4306400194,raw_author_name.search:vaswani,primary_topic.field.id:17");
expect(url.searchParams.get("sort")).toBe("cited_by_count:desc");
expect(url.searchParams.get("per_page")).toBe("25");
expect(url.searchParams.get("page")).toBe("2");
expect(url.searchParams.get("select")).toBe(
  "title,authorships,abstract_inverted_index,cited_by_count,locations,is_retracted");
```

  Also:
  - `newest` replaces `locations.source.id` with `primary_location.source.id`, adds `to_publication_date:2026-12-12` and sorts by `publication_date:desc`;
  - `relevance` sends no `sort`; an author-only search sends no `search`;
  - `C*-algebras` is sent as `C -algebras`: each of `* ? ~` becomes a space and whitespace is collapsed;
  - author `a,b|c:d!e` is sent as `a b c d e`.

- [ ] **Step 2: Run** `npm test`. Expected: FAIL. **Step 3: Implement. Step 4: Run** `npm run check`. Expected: PASS.

A query made only of removed characters counts as blank, so `isRunnable` is false for `*`. Export the cleaning function from `search.ts` and use it in both places.

- [ ] **Step 5: Commit**: `git commit -m "feat: build OpenAlex requests from shareable search addresses"`

---

### Task 4: OpenAlex client

**Files:**
- Create: `src/openalex/client.ts`, `src/openalex/api-key.ts`, `scripts/check-api.ts`
- Test: `src/openalex/client.test.ts`, `src/openalex/api-key.test.ts`

**Interfaces:**
- Consumes: `buildRequestUrl`, `parseResponse`, `Search`, `SearchResult`.
- Produces:

```ts
// client.ts
export type FailureKind = "daily-limit" | "bad-key" | "unavailable";
export class OpenAlexError extends Error { readonly kind: FailureKind }
export interface ClientOptions { fetch?: typeof fetch; cache?: Storage | null; apiKey?: () => string | null; today?: () => Date }
export interface Client { search(search: Search, signal: AbortSignal): Promise<SearchResult> }
export function createClient(options?: ClientOptions): Client;
// api-key.ts
export function readApiKey(storage: Storage | null): string | null;
export function saveApiKey(storage: Storage | null, key: string): boolean; // false when blank or not stored
export function removeApiKey(storage: Storage | null): void;
```

- [ ] **Step 1: Write the failing tests**, using a fake `fetch` and an in-memory `Storage`:
  - a second identical search resolves from the cache with one `fetch` call; a different page calls again;
  - the key is sent as `Authorization: Bearer <key>` and appears in neither the URL nor any cache key;
  - without a key no `Authorization` header is sent, which avoids a preflight;
  - status 401 rejects with `bad-key`;
  - status 429 with body `{ "reason": "daily_budget" }`, or with header `X-RateLimit-Remaining: 0`, rejects with `daily-limit`;
  - any other 429 waits for `Retry-After` (at most 5 seconds) and retries once, then rejects with `unavailable` (use fake timers);
  - status 500, a rejected `fetch`, invalid JSON, and no answer within 15 seconds each reject with `unavailable`;
  - aborting the caller's signal rejects with an `AbortError`, not an `OpenAlexError`;
  - failures are never cached; when `setItem` throws, entries under `papersieve:response:` are cleared, the write is tried once more, and the search still resolves;
  - an unreadable cached entry is ignored and fetched again.

- [ ] **Step 2: Run** `npm test`. Expected: FAIL. **Step 3: Implement.**

Cache the parsed `SearchResult`, not the raw response, which is about 300 kB per page. The key is stored under `papersieve:openalex-key`.

- [ ] **Step 4: Write `scripts/check-api.ts`**

It runs one live search for `attention is all you need` with no cache, exits 0 and prints `OK 1706.03762 is first` when the first ID matches, and exits 1 with the IDs received otherwise. `check:api` is `node scripts/check-api.ts`.

- [ ] **Step 5: Verify and commit**

Run: `npm run check && npm run check:api`. Expected: all pass, and `OK 1706.03762 is first`.

```bash
git add -A && git commit -m "feat: add an OpenAlex client with caching and clear failures"
```

---

### Task 5: Kept and let-go state

**Files:**
- Create: `src/sieve/sieve.ts`
- Test: `src/sieve/sieve.test.ts`

**Interfaces:**
- Consumes: `Paper`.
- Produces:

```ts
export type Verdict = "kept" | "let-go" | "unjudged";
export interface Sieve {
  verdict(arxivId: string): Verdict;
  kept(): readonly Paper[];               // most recently kept first
  keep(paper: Paper): void;
  remove(arxivId: string): void;          // kept -> unjudged
  letGo(arxivId: string): void;
  undoLetGo(arxivId: string): void;
  subscribe(listener: () => void): () => void;
  isSaving(): boolean;                    // false when storage is blocked or full
}
export function createSieve(storage: Storage | null, events?: EventTarget, now?: () => number): Sieve;
```

Stored under `papersieve:sieve`: `{ version: 1, kept: { paper: Paper, keptAt: number }[], letGo: string[] }`.

- [ ] **Step 1: Write the failing tests**
  - keep, then a new `createSieve` on the same storage: `verdict` is `kept` and `kept()` returns the whole paper;
  - two papers kept in turn come back newest first; keeping the same paper twice stores it once;
  - `letGo` on a kept paper removes it from `kept()`; `undoLetGo` restores it in its old position;
  - `letGo` then `undoLetGo` on an unjudged paper returns it to `unjudged`;
  - two sieves on one storage: A keeps paper 1, B keeps paper 2 without having received any event; storage holds both;
  - a `storage` event for `papersieve:sieve` on `events` refreshes state and notifies listeners; other keys do not;
  - stored `{not json` and `{"version": 99}` each give an empty sieve, and the original text is moved to `papersieve:sieve:unreadable-<timestamp>`;
  - a stored entry without a valid arXiv ID is skipped and the others are kept;
  - with `null` storage or a throwing `setItem`, `keep` still works in memory, `isSaving()` is false and listeners run; it becomes true again after a successful write.

- [ ] **Step 2: Run** `npm test`. Expected: FAIL.

- [ ] **Step 3: Implement**

Every change reads storage again, applies itself to that state and writes it back, so tabs do not overwrite each other. When a write has failed, memory is the source of truth. The previous `kept` entry of a let-go paper is remembered in memory only.

- [ ] **Step 4: Run** `npm run check`. Expected: PASS. **Step 5: Commit**: `git commit -m "feat: remember kept and let-go papers in the browser"`

---

### Task 6: BibTeX export

**Files:**
- Create: `src/bibtex/bibtex.ts`
- Test: `src/bibtex/bibtex.test.ts`

**Interfaces:**
- Produces: `export function toBibtex(papers: readonly Paper[]): string;`

- [ ] **Step 1: Write the failing tests**

```ts
expect(toBibtex([attention])).toBe(`@misc{vaswani2017attention,
  title = {Attention Is All You Need},
  author = {Ashish Vaswani and Noam Shazeer},
  year = {2017},
  eprint = {1706.03762},
  archivePrefix = {arXiv},
  url = {https://arxiv.org/abs/1706.03762}
}
`);
```

  Titles, input to output:

| Input | Output |
| --- | --- |
| `Q&A: 50% of #1_a` | `Q\&A: 50\% of \#1\_a` |
| `The $\ell_\infty$ norm & $x^{2}$` | `The $\ell_\infty$ norm \& $x^{2}$` |
| `Costs $5 today` | `Costs \$5 today` |
| `Already \& escaped` | `Already \& escaped` |
| `Open { brace` and `Close } brace` | `Open  brace` and `Close  brace` |
| `{BERT} explained` | `{BERT} explained` |

  Also: colliding keys become `smith2020graphs`, `smith2020graphsa`, `smith2020graphsb`; `Erdős, Paul` gives the key part `erdos`; leading `a an the on of in for to and is are with from` are skipped when choosing the title word; no authors gives `anonymous` in the key and omits `author`; an author named `Research and Development Group` is wrapped in braces; papers are separated by one blank line; no papers give an empty string.

- [ ] **Step 2: Run** `npm test`. Expected: FAIL. **Step 3: Implement. Step 4: Run** `npm run check`. Expected: PASS.

Split the text into math (`$...$`, `$$...$$` with a closing delimiter) and the rest, and escape only the rest. Outside math, leave a backslash followed by a letter or an escaped character as it is; write any other as `\textbackslash{}`, and `~ ^` as `\textasciitilde{}` and `\textasciicircum{}`. A removed brace leaves its surrounding spaces alone.

- [ ] **Step 5: Commit**: `git commit -m "feat: export papers as BibTeX without damaging math"`

---

### Task 7: Highlighting and display text

**Files:**
- Create: `src/highlight/highlight.ts`, `src/ui/format.ts`
- Test: `src/highlight/highlight.test.ts`, `src/ui/format.test.ts`

**Interfaces:**
- Produces:

```ts
export interface TextPart { text: string; match: boolean }
export function splitMatches(text: string, query: string): TextPart[]; // joining every part gives the text back
// format.ts
export function formatAuthors(authors: readonly string[]): string;
export function formatPosted(posted: Paper["posted"]): string;
export function formatCitations(count: number): string;
export function formatCount(total: number): string;
export function formatLimitReset(now: Date, timeZone?: string): string;
```

- [ ] **Step 1: Write the failing tests**
  - `splitMatches("Graphs and graph theory", "graph")` marks `Graphs` and `graph`;
  - query words of three letters or more match the start of a word and mark the whole word; shorter ones match only the whole word; `art` does not mark `smart`;
  - case and accents are ignored: `schrodinger` marks `Schrödinger`;
  - common words (`a an the of in on for to and or is are all you with`) are ignored unless the query has nothing else: `attention is all you need` marks `Attention` and `Need`, while `is all` marks both words;
  - an empty query gives one unmatched part; `a+b(` does not throw;
  - joined parts equal the input for every case above.
  - authors: `A`; `A and B`; `A, B and C`; `A, B, C and 1 other`; `A, B, C and 5 others`; none gives `Unknown authors`;
  - `Posted June 2017`; `not cited yet`, `cited once`, `cited 131,834 times`; `1 paper`, `231,021 papers`;
  - `formatLimitReset(new Date("2026-12-12T10:00:00Z"), "Europe/Rome")` is `01:00`, and in July it is `02:00`.

- [ ] **Step 2: Run** `npm test`. Expected: FAIL. **Step 3: Implement. Step 4: Run** `npm run check`. Expected: PASS.

Walk the text with `/[\p{L}\p{N}\p{M}]+/gu` and compare folded words (`normalize("NFD")`, marks removed, lower case), so no index mapping is needed. The limit resets at the next midnight UTC.

- [ ] **Step 5: Commit**: `git commit -m "feat: highlight matched words and format paper details"`

---

### Task 8: Visual system and page shells

**Files:**
- Create: `src/styles/tokens.css`, `base.css`, `layout.css`, `src/ui/dom.ts`
- Modify: `index.html`, `kept.html`, `src/ui/search-page.ts`, `src/ui/kept-page.ts`
- Test: `tests/e2e/home.spec.ts`, `src/ui/dom.test.ts`

**Interfaces:**
- Produces:
  - `h(tag, attributes?, ...children)`: creates an element; string children become text nodes; attributes `false`, `null` and `undefined` are omitted; `true` gives an empty attribute.
  - `index.html` hooks: `form#search-form` with controls named `q`, `author`, `field`, `sort`; `#search-error`; `#examples`; `#strip`; `section#results` (hidden) holding `h2#result-count` with `tabindex="-1"`, `ol#papers`, `nav#pages`; `aside#tray` labelled `Kept papers`; `#message`; `[data-kept-count]`; `p#announcer` with `role="status"`.
  - `<body data-view="home">` or `"results"`.

Use the frontend-design and modern-web-guidance skills before writing CSS.

- [ ] **Step 1: Write the failing tests**: `h("p", {}, "<b>x</b>")` contains text and no element; on the home page the fields `Search arXiv papers`, `Author` and `Field` are found by label, the search landmark exists, the first screen at 1280x720 and 375x667 shows the Search button without scrolling, and no request leaves the site's own origin.

- [ ] **Step 2: Run** `npm test && npm run test:e2e -- --project=chromium home`. Expected: FAIL.

- [ ] **Step 3: Build the shells and styles**

  - Tokens take the spec's light values on `:root` and the dark ones in `@media (prefers-color-scheme: dark)`, with `color-scheme: light dark`.
  - Fonts: the two Fontsource variable packages with their default `swap`, plus `font-size-adjust: from-font`.
  - Home: full-height (`100dvh`) deep water, heading, search field, filters, example links `graph neural networks`, `prime gaps`, `dark matter halo`, and a strip of 25 empty holes.
  - Results: compact header; from 64rem the list and the tray sit side by side; below that the tray is not displayed.
  - Focus is a 3px outline that contrasts with both water and page colors. Targets are at least 24px, and 44px under `(pointer: coarse)`.
  - The sort control is shown only in the results view.
  - Footer: searches are sent to OpenAlex; not affiliated with arXiv or OpenAlex; link to the source code.

- [ ] **Step 4: Look at it**: take screenshots of both pages at 1280 and 375 wide, light and dark, compare them with the spec's wireframes and anti-goals, and fix what differs.

- [ ] **Step 5: Verify and commit**: `npm run check` and the home tests pass.

```bash
git add -A && git commit -m "feat: add the sieve visual system and page shells"
```

---

### Task 9: Search and results

**Files:**
- Create: `src/ui/paper-item.ts`, `src/ui/announce.ts`, `src/styles/paper.css`, `tests/e2e/support.ts`, `tests/fixtures/page-two.json`
- Modify: `src/ui/search-page.ts`
- Test: `tests/e2e/search.spec.ts`

**Interfaces:**
- Consumes: `createClient`, `readSearch`, `writeSearch`, `isRunnable`, `splitMatches`, the formatters, `h`.
- Produces:

```ts
export function announce(message: string): void;
export interface PaperItemOptions { query: string; actions: readonly HTMLElement[] }
export function createPaperItem(paper: Paper, options: PaperItemOptions): HTMLLIElement;
// tests/e2e/support.ts
export function mockOpenAlex(page: Page, reply: (url: URL) => { status?: number; json?: unknown; headers?: Record<string, string>; delayMs?: number } | "offline"): Promise<URL[]>; // returns the list of calls, which keeps growing
```

`mockOpenAlex` also fails the test on any request to another outside host.

- [ ] **Step 1: Write the failing tests**
  - searching from home shows `231,021 papers` (the fixture's total), puts the query in the address and title (`attention is all you need - PaperSieve`), moves focus to the count and announces it;
  - each paper has an `h3` linked to `https://arxiv.org/abs/1706.03762`, the formatted details, highlighted words in `<mark>`, and a PDF link named `PDF: Attention Is All You Need`;
  - `Read full abstract` is a button with `aria-expanded` that toggles; it is absent when the abstract fits in three lines;
  - a null abstract shows `No abstract available here. Read it on arXiv.`, with the last sentence as the link; a retracted paper shows `Retracted`;
  - a deep link with `?q=...&field=17&sort=cited&page=2` fills every control and runs once, without moving focus;
  - in the results view, changing Sort or Field reruns the search from page 1 and leaves focus on the control; on home, changing Field sends nothing; Next and Previous are links, and Next is missing on the last page and on page 400;
  - Back returns to the previous search with no new request, and then to home;
  - `Newest` shows `Newest shows preprints without a journal version.`;
  - with an author only, Relevance is disabled and Most cited is selected;
  - submitting nothing shows `Enter a keyword or an author.`, focuses the field, marks it `aria-invalid`, and sends nothing;
  - the first search delayed by 800 ms and the second immediate: only the second one's papers appear, even after one second.

- [ ] **Step 2: Run** `npm run test:e2e -- --project=chromium search`. Expected: FAIL.

- [ ] **Step 3: Implement**

One function, `show(search, { moveFocus })`, handles submit, control changes, paging links and `popstate`; only the first three push an address, and only submit and paging move focus. Starting it aborts the previous request. While loading, the old list stays and `#results` gets `aria-busy="true"`; text appears after 400 ms: `Searching…`. Home to results uses `document.startViewTransition` when it exists and reduced motion is not requested. Highlighting covers the keyword field only. Whether an abstract needs its button is measured with a `ResizeObserver`.

- [ ] **Step 4: Verify and commit**: the search tests and `npm run check` pass.

```bash
git add -A && git commit -m "feat: search papers and read abstracts in place"
```

---

### Task 10: Keep, let go, and the sieve strip

**Files:**
- Create: `src/ui/sieve-strip.ts`, `src/ui/kept-tray.ts`, `src/ui/export.ts`
- Modify: `src/ui/search-page.ts`, `src/ui/paper-item.ts`, `src/styles/paper.css`, `src/styles/layout.css`
- Test: `tests/e2e/judge.spec.ts`

**Interfaces:**
- Consumes: `Sieve`, `toBibtex`, `announce`, `createPaperItem`.
- Produces:

```ts
export function renderStrip(container: HTMLElement, verdicts: readonly Verdict[]): void;
export function renderTray(container: HTMLElement, papers: readonly Paper[]): void;
export function renderKeptCount(count: number): void; // every [data-kept-count]
export function downloadBibtex(papers: readonly Paper[]): void; // papersieve.bib
export function createLetGoItem(paper: Paper, onUndo: () => void): HTMLLIElement;
```

- [ ] **Step 1: Write the failing tests**
  - Keep is a button named `Keep: Attention Is All You Need`; pressing it sets `aria-pressed="true"` without changing the name, shows `Kept 1`, adds the paper to the tray, makes the first hole gold and changes the summary to `5 to judge, 1 kept, 0 let go`; pressing it again undoes all of that;
  - Let go collapses the paper to `Let go: <title>` with a button named `Undo: <title>`, which receives focus; Undo restores the paper and focuses its Let go button;
  - letting go a kept paper empties the tray, and Undo fills it again;
  - both states survive a reload, and a let-go paper stays collapsed in a different search;
  - none of these actions sends a request to OpenAlex;
  - keeping a paper in a second tab updates the first one's count;
  - each change is announced once: `Kept: <title>`, `Removed: <title>`, `Let go: <title>`, `Restored: <title>`;
  - Export .bib downloads `papersieve.bib` starting with `@misc{vaswani2017attention,`; with nothing kept the tray says `Papers you keep appear here.` and has no export button.

- [ ] **Step 2: Run** `npm run test:e2e -- --project=chromium judge`. Expected: FAIL.

- [ ] **Step 3: Implement**

The holes are `aria-hidden`; the summary next to them is ordinary text. Sizes: 10px unjudged, 16px kept, 10px ring let go, with a 200 ms transition that reduced motion removes. A change replaces only that paper's `<li>` and the strip, so scroll position and open abstracts survive. The visible button text is `Keep` or `Kept`; `aria-label` holds the constant name.

- [ ] **Step 4: Verify and commit**: the judge and search tests and `npm run check` pass.

```bash
git add -A && git commit -m "feat: keep or let go papers through the sieve"
```

---

### Task 11: Kept papers page

**Files:**
- Modify: `kept.html`, `src/ui/kept-page.ts`
- Test: `tests/e2e/kept.spec.ts`

**Interfaces:**
- Consumes: `createSieve`, `createPaperItem` (with `query: ""`), `downloadBibtex`, `renderKeptCount`, `announce`.

- [ ] **Step 1: Write the failing tests**, seeding `papersieve:sieve` with `page.addInitScript`:
  - papers appear most recent first, with abstracts, PDF links and no request to OpenAlex;
  - `Saved in this browser only, which may clear it over time. Export to keep a copy.` is shown;
  - `Remove: <title>` removes the paper and moves focus to the next paper's Remove button, to the previous one after the last, and to the `h1` when none are left;
  - Export .bib contains every paper;
  - the empty page shows `No kept papers yet. Search arXiv and press Keep on the ones worth reading.`, a link to search, and no export button;
  - the header link to this page has `aria-current="page"`.

- [ ] **Step 2: Run** `npm run test:e2e -- --project=chromium kept`. Expected: FAIL. **Step 3: Implement. Step 4: Run** it with `npm run check`. Expected: PASS.

- [ ] **Step 5: Commit**: `git commit -m "feat: add the kept papers page"`

---

### Task 12: Empty, limit and failure states

**Files:**
- Create: `src/ui/messages.ts`, `src/ui/key-form.ts`
- Modify: `src/ui/search-page.ts`, `src/ui/kept-page.ts`
- Test: `tests/e2e/failures.spec.ts`

**Interfaces:**
- Consumes: `OpenAlexError`, `formatLimitReset`, the key functions, `Sieve.isSaving`.
- Produces:

```ts
export function noResults(): HTMLElement;
export function failure(kind: FailureKind, context: { search: Search; now: Date; onRetry: () => void; onKeyChange: () => void }): HTMLElement;
export function notSaving(): HTMLElement;
export function createKeyForm(onChange: () => void): HTMLElement;
```

- [ ] **Step 1: Write the failing tests**, one per row of the spec's error table, checking the exact copy:
  - no results;
  - daily limit, with the clock fixed at 2026-12-12T10:00Z and the time zone at Europe/Rome: the text ends with `They reset at 01:00.`, and the arXiv link is `https://arxiv.org/search/?query=prime+gaps&searchtype=all` (`searchtype=author` for an author-only search);
  - saving a key there reruns the search with `Authorization: Bearer test-key`, and the key is not in any requested URL;
  - refused key: the message, the key field and `Remove key`, which reruns the search without the header;
  - offline: the message and `Try again`, which succeeds once the mock recovers;
  - storage blocked (make `Storage.prototype.setItem` throw): Keep still works, and the warning appears after the first Keep;
  - JavaScript off: the `<noscript>` message and its link;
  - in every network failure above, the tray still lists kept papers and exports them.

- [ ] **Step 2: Run** `npm run test:e2e -- --project=chromium failures`. Expected: FAIL.

- [ ] **Step 3: Implement**

Failures replace the result list, are announced, and receive focus when the visitor started the search. The footer of the search page also holds the key form inside `<details>` named `OpenAlex key`, so a saved key can be removed at any time. The field is `type="password"` with `autocomplete="off"` and the hint `Stored in this browser and sent only to OpenAlex.`, next to a link to `https://openalex.org/settings/api-key`.

- [ ] **Step 4: Verify and commit**: the failure tests and `npm run check` pass.

```bash
git add -A && git commit -m "feat: explain limits and failures with a next step"
```

---

### Task 13: Accessibility and browser checks

**Files:**
- Test: `tests/e2e/accessibility.spec.ts`
- Modify: whatever the tests show to be wrong

- [ ] **Step 1: Write the tests**
  - axe with tags `wcag2a wcag2aa wcag21a wcag21aa` finds nothing on home, results (one paper kept, one let go, one abstract open), kept page (filled and empty), and the daily-limit message, each in light and dark;
  - keyboard only: search, open an abstract, Keep, Let go, Undo, reach the kept page (skip this one in WebKit, which does not tab to links by default);
  - at 320x640 `document.documentElement.scrollWidth` is 320 in every state above, with a 120-character unbroken title;
  - with `forcedColors: "active"`, the three hole states have different computed sizes or borders, and buttons have a visible border;
  - with `reducedMotion: "reduce"`, `startViewTransition` is not called.

- [ ] **Step 2: Run and fix**: `npm run test:e2e` on all three browsers. Fix the code, not the tests. Expected at the end: all pass.

- [ ] **Step 3: Review the design**: screenshots of home, results, kept and limit states at 1280, 768 and 320, light and dark. Check them against the spec's anti-goals and remove whatever does not earn its place.

- [ ] **Step 4: Commit**: `git commit -m "test: check accessibility, reflow and reduced motion"`

---

### Task 14: Checks, deployment and README

**Files:**
- Create: `.github/workflows/site.yml`, `docs/screenshot.png`
- Modify: `README.md`

- [ ] **Step 1: Write the workflow**

  - Triggers: `push` on every branch, and `pull_request`. Top-level `permissions: contents: read`.
  - Job `check`: `actions/checkout@v7`, `actions/setup-node@v7` with `.nvmrc` and the npm cache, `npm ci`, `npm run check`, `npx playwright install --with-deps`, `npm run test:e2e`; upload the Playwright report with `actions/upload-artifact@v7` on failure; on `main` upload `dist` with `actions/upload-pages-artifact@v5`.
  - Job `deploy`: needs `check`, runs only for a push to `main`, with permissions `pages: write` and `id-token: write`, environment `github-pages`, concurrency group `pages` without cancelling, using `actions/configure-pages@v6` and `actions/deploy-pages@v5`.

- [ ] **Step 2: Rewrite the README**

What it does and the live link; a screenshot of results; how keeping, letting go and exporting work; where data is stored and what is sent to OpenAlex; `npm install`, `npm run dev`, `npm run check`, `npm run test:e2e`, `npm run check:api`; a short architecture section; limits (daily searches, browser storage); credits to OpenAlex, arXiv and the fonts; the statement that PaperSieve is not affiliated with arXiv or OpenAlex; the `v1-flask` tag; the MIT license.

- [ ] **Step 3: Verify from a clean copy**

Clone the branch into a new empty folder outside the repository, then run `npm ci && npm run check && npm run test:e2e && npm run check:api`. Expected: all pass. Then open the preview in a browser, run one real search, keep a paper and export it.

- [ ] **Step 4: Commit**: `git commit -m "ci: check every push and deploy to GitHub Pages"`

- [ ] **Step 5: Hand over the owner's steps**

In this order: set Pages to "GitHub Actions" in the repository settings; push the branch and the `v1-flask` tag; open and merge the pull request; check the live site; run the NVDA and Firefox pass; update the repository's description and website link.
