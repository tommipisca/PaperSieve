# PaperSieve 2: static site and "sieve" redesign

Status: approved on 2026-12-12; facts marked (added) were verified afterwards
Date: 2026-12-12

Items marked **(call)** were chosen while writing this document, not by the
project owner. They are proposals and can be changed.

## Intent

PaperSieve should be something anyone can open from a link and use at once,
and a project worth showing. Today it only runs locally, its search returns
poor results, and its look is tidy but generic.

Version 2 is a static site on GitHub Pages at
`https://tommipisca.github.io/PaperSieve/`. Its interface is built around the
name: you run papers through a sieve, keep the ones that matter and let the
rest go.

**Audience:** students and researchers deciding what is worth reading.
**The job of the page:** help someone judge a list of papers quickly.

## Goals

1. A visitor can search from the first screen, with no account, no install and
   no waiting for a server to wake up.
2. Searching for a known title returns that paper first. Reference case:
   `attention is all you need` returns arXiv 1706.03762 as the first result.
3. A visitor can judge each paper without leaving the page: full abstract,
   matched words highlighted, then Keep or Let go.
4. Kept papers survive closing the browser and export to valid BibTeX.
5. WCAG 2.1 AA is met and checked automatically, in light and dark themes.
6. Every push is tested; every merge to `main` is deployed.

## Non-goals

- Accounts, or syncing kept papers between devices.
- Any server code, database or proxy.
- Rendering LaTeX math. Titles and abstracts show their source text.
- Single-key shortcuts. Every action works with Tab, Enter and Space.
- Importing favorites from the Flask version, which was never deployed.
- Full-text search, recommendations or AI summaries.

## Anti-goals

The redesign has failed, even if it works, when:

- the sieve is only decoration and does not show the state of the list;
- judging a paper takes more clicks than it does today;
- it looks like a template: emoji icons, identical floating cards, a landing
  page that has to be clicked through to reach the search.

## Constraints

### GitHub Pages

- Static files only, served from the `/PaperSieve/` base path.
- Response headers cannot be set, so the Content Security Policy goes in a
  `<meta>` tag. `frame-ancestors` does not work there; clickjacking protection
  is not available. The risk is low: there are no accounts, and every action is
  local and reversible.
- `localStorage` is shared by every site under `tommipisca.github.io`. Keys are
  prefixed with `papersieve:`.
- Safari can delete a site's `localStorage` after seven days of use without a
  visit to that site. Kept papers are therefore not a permanent archive, and the
  interface says so.

### Data source

arXiv's API sends no CORS headers, so a web page cannot read it. Data comes
from [OpenAlex](https://openalex.org) instead, whose data is CC0.

Checked against the live API on 2026-12-12:

| Fact | Consequence |
| --- | --- |
| A search costs 10 credits. Without a key the budget is 1,000 credits a day, so about 100 searches | Cache results, and explain the limit when it is reached |
| A free personal key raises the budget 10 times | Let visitors add their own key. Never ship one in the code |
| All 150 sampled results had an arXiv ID | Build arXiv links from the ID |
| 7 of the 150 had no abstract | Design that state |
| `publication_date` is often the journal's date | Show the month encoded in the arXiv ID |
| Results stop at 10,000 records | Stop at page 400, with 25 results per page |
| There are no arXiv categories such as `cs.CV` | Filter by OpenAlex field |
| Characters such as `,` and `\|` are filter syntax | Strip them from the author before building the filter |

(added) Without a key the limit applies per IP address, so people on one campus
network share it. A key can be sent in an `Authorization: Bearer` header, which
keeps it out of addresses and logs. A `*` after fewer than three letters, as in
`C*-algebras`, makes OpenAlex answer 400, so wildcard characters are replaced
with spaces.

## Approaches considered

### Hosting

| Option | Trade-off |
| --- | --- |
| **GitHub Pages + OpenAlex (chosen)** | Instant, free, nothing to operate, better relevance and citation counts. Needs JavaScript and loses arXiv's categories |
| Render + Neon, keeping Flask | Keeps the Python code. One-minute cold starts, and one arXiv request every 3 seconds for the whole site |
| Heroku student credits | Always on. Needs approval and a payment card |

### Visual direction

| Option | Trade-off |
| --- | --- |
| **The sieve, with the reading desk's abstract and highlights (chosen)** | The name becomes the way the app works |
| The shelf: one color per field | Vivid and good for browsing, weaker for judging papers |
| The reading desk alone | Best for reading, shows few results per screen |

### Stack (call)

| Option | Trade-off |
| --- | --- |
| **TypeScript and Vite, no UI framework (chosen)** | Types catch mistakes in API data, small output, simple tests |
| Plain JavaScript with no build step | Fewer tools, but no types, font subsetting or hashed file names |
| React or similar | Adds weight and concepts for two pages and one list |

## What the visitor sees

### Pages

- `index.html`: search. Without a query it is the home page.
- `kept.html`: the full list of kept papers.

### Home

The whole first screen is deep water blue. It holds the name, one large search
field, a Search button, the filters and three example searches as links. There
is no slogan, feature list or separate call to action.

```
+--------------------------------------------------------------+
| PaperSieve                                           Kept 3  |
|                                                              |
|   Search arXiv papers                                        |
|   [ keyword or title                          ] [ Search ]   |
|   Author [            ]   Field [ All fields ]               |
|                                                              |
|   Try: graph neural networks, prime gaps, dark matter halo   |
|                                                              |
|  o  o  o  o  o  o  o  o  o  o  o  o  o  o  o  o  o  o  o  o  |
+--------------------------------------------------------------+
```

### Results

After a search the blue area shrinks to a header and the list appears below.
This is the only large animation in the app, and it is skipped when the visitor
prefers reduced motion.

```
+--------------------------------------------------------------+
| PaperSieve                                           Kept 3  |
| [ attention is all you need               ] [ Search ]       |
| Author [        ]  Field [ All fields ]  Sort [ Relevance ]  |
|  @  .  o  o  o  o  o  o  o  o  o  o  o  o  o  o  o  o  o  o  |
+-------------------------------------------+------------------+
| 231,021 papers                            | Kept papers      |
|                                           |                  |
| Attention Is All You Need                 | | Attention Is   |
| Ashish Vaswani, Noam Shazeer and 6 others | | All You Need   |
| Posted June 2017, cited 131,834 times     |                  |
| The dominant sequence transduction ...    | | Prime gaps ... |
| Read full abstract                        |                  |
| [v Keep]  [Let go]  [PDF]                 | [Export .bib]    |
|-------------------------------------------|                  |
| Let go: Not All Attention Is ...   Undo   |                  |
|-------------------------------------------|                  |
| Tensor Product Attention Is All You Need  |                  |
+-------------------------------------------+------------------+
```

**The sieve strip** is the one memorable element, and it carries information.
There is one hole per result on the page, in the same order as the list:

| State | Hole |
| --- | --- |
| Not judged yet | solid white |
| Kept | larger, solid gold |
| Let go | hollow ring |

Size and fill differ as well as color. The strip is hidden from assistive
technology; the text "22 to judge, 1 kept, 2 let go" sits next to it for
everyone.

**A paper** shows its title (linked to arXiv), up to three authors followed by
"and N others", the month it was posted, citations, the abstract and its
actions.

- The abstract shows three lines. "Read full abstract" opens it in place.
- Words from the keyword field are highlighted in the title and abstract.
- With no abstract, the text is "No abstract available here. Read it on arXiv."
- Retracted papers carry a visible "Retracted" label.

**Keep** adds the paper to the kept list and fills its hole. Pressing it again
removes the paper.

**Let go** collapses the paper to one line with Undo. It stays collapsed in
later searches, so the same paper is not judged twice, but it is never removed
silently. A kept paper that is let go leaves the kept list.

**The kept tray** sits beside the results from 64rem up. Below that width the
"Kept 3" link in the header opens `kept.html`.

### Kept papers page

The same paper layout, most recently kept first, with Remove and Export .bib.
One line says: "Saved in this browser only, which may clear it over time. Export
to keep a copy." When it is empty: "No kept papers yet. Search arXiv and press Keep on the
ones worth reading."

### Filters and sorting

- **Field:** All fields, plus the OpenAlex fields with more than 25,000 arXiv
  papers **(call)**: Physics and Astronomy, Computer Science, Mathematics,
  Engineering, Materials Science, Economics, Social Sciences, Decision
  Sciences, Biochemistry and Molecular Biology, Earth Sciences, Medicine.
- **Sort:** Relevance, Most cited, Newest.
- **Newest** only includes papers whose main version is the arXiv one, dated
  today or earlier. Without this, papers posted years ago reappear when a journal publishes them. A short
  note says so: "Newest shows preprints without a journal version."
- A keyword or an author is required. With an author only, Relevance is not
  available, so results are ordered by citations.

The address holds the whole search (`?q=&author=&field=&sort=&page=`), so it
can be bookmarked and shared, and Back works.

### When things go wrong

| Situation | Message and next step |
| --- | --- |
| Nothing typed | "Enter a keyword or an author." Focus moves to the keyword field |
| No results | "No papers match this search. Try fewer words or another field." |
| Daily limit reached | "You've used today's free searches. They reset at 01:00." in local time, with a link to search on arXiv and a field for a personal OpenAlex key |
| Personal key refused (added, **call**) | "OpenAlex didn't accept your key. Check it or remove it." with the key field |
| OpenAlex under load (added, **call**) | "OpenAlex is busy right now. Try again in a moment." with a Try again button |
| Offline or server error | "Couldn't reach OpenAlex. Check your connection and try again." with a Try again button |
| Storage blocked or full | "This browser isn't saving your kept papers. Export them before you leave." |
| JavaScript off | A `<noscript>` message with a link to arXiv's own search |

Kept papers remain usable in every one of these cases.

## Visual system

| Name | Light | Dark | Use |
| --- | --- | --- | --- |
| Deep water | `#16404a` | `#16313a` | Header, home page |
| Ink | `#10272d` | `#e6eff0` | Text |
| Silt | `#48636a` | `#9db5ba` | Secondary text |
| Shallow water | `#e4ecec` | `#16313a` | Kept tray |
| Page | `#ffffff` | `#0d1f24` | Background |
| Gold | `#f2b705` | `#f2b705` | Kept papers and the Search button only |
| Highlight | `#fbe7a1` | `#5a4500` | Matched words |
| Field border | `#5f7b82` | `#6b8a92` | Form controls |

- Highlighted words always use Ink. Silt on the dark highlight is only 4.27:1.
- Every other text pair was computed at 4.5:1 or better, and field borders at 3:1 or
  better. Gold on white is only 1.82:1, so gold is never text, nor the only
  sign of a state, on a light background.
- **Type:** Bricolage Grotesque for the interface and titles. STIX Two Text,
  made for scientific publishing, for abstracts **(call)**. Both are under the
  Open Font License and served from the site itself.
- **Layout:** left-aligned rows separated by thin rules, not cards. Text lines
  stay under 80 characters. Corners are 4px on controls and square elsewhere.
- **Motion:** the home-to-results change, and the hole that fills or empties
  after Keep or Let go. Nothing moves on hover.
- **Theme:** follows the system setting. There is no manual switch **(call)**.

## Accessibility

- Landmarks: `header`, `search`, `main`, `footer`, and a labelled `aside` for
  the tray. One `h1` per page. The result count is an `h2`, and
  each paper in the list below it has an `h3`.
- Controls include the paper's title in their accessible name, such as
  "Keep: Attention Is All You Need". Keep uses `aria-pressed` and its name does
  not change.
- After Let go, focus moves to that paper's Undo button. After Undo, it returns
  to Let go. After a removal on `kept.html`, it moves to the next paper, or to
  the heading when none are left.
- One polite live region announces the result count and Keep or Let go changes.
- After a search, focus moves to the result count.
- Targets are at least 24 by 24 CSS pixels, and 44 on touch screens.
- Content reflows at 320 CSS pixels with no horizontal scrolling. Forced colors
  mode keeps every control and state visible.

## Architecture

```
index.html   kept.html
src/
  openalex/    build request URLs, fetch, turn responses into Paper
  sieve/       kept and let-go state, saved in localStorage
  bibtex/      Paper -> BibTeX entry
  highlight/   split text into matched and unmatched parts
  search-url/  read and write the search in the address
  ui/          render pages and handle events
  styles/
tests/         end-to-end tests and recorded API responses
```

Everything except `ui/` is free of DOM code and is unit tested. `ui/` receives
data and calls those modules. Nothing outside `openalex/` knows the API's
format, so the data source can be replaced in one place.

```ts
interface Paper {
  arxivId: string;         // "1706.03762" or "hep-th/9901001", no version
  title: string;
  authors: string[];
  abstract: string | null;
  posted: { year: number; month: number }; // from the arXiv ID
  citations: number;
  retracted: boolean;
}
```

### Data flow

1. A submitted form updates the address, which starts the search.
2. `openalex/` requests only the fields it needs, 25 per page, filtered to
   papers with an arXiv location. A newer search cancels the previous one.
3. Abstracts arrive as a word index and are rebuilt into text. Results with no
   valid arXiv ID are dropped, and duplicates by arXiv ID are merged.
4. Responses are cached in `sessionStorage`, so Back and reload cost nothing.
5. Keep stores the whole `Paper`, so `kept.html` makes no requests. Let go
   stores only the ID.

Stored data carries a version number. Unreadable data is set aside under
another key, not deleted. Open tabs stay in sync through the `storage` event.

### BibTeX

Entries are `@misc` with `title`, `author`, `year`, `eprint`,
`archivePrefix = {arXiv}` and `url`. Keys look like `vaswani2017attention`, with
a letter added when two collide. Special characters are escaped outside math,
and unbalanced braces are repaired. The current version escapes every brace,
which damages math in titles.

### Security and privacy

- Text from the API is inserted as text, never as HTML.
- Links are built from a validated arXiv ID, never taken from the response.
- The policy allows scripts, styles and fonts from the site itself, and
  connections to `https://api.openalex.org` only.
- There are no cookies, analytics or third-party files. The footer says that
  searches are sent to OpenAlex.
- A personal key is kept in `localStorage` and sent only to OpenAlex. The field
  says so and offers Remove key.

### Browser support

Features that are Baseline widely available are used freely. Newer ones, such
as view transitions, are added only where the page works without them.

## Testing

- **Unit (Vitest):** request building, including characters with filter
  meaning; response parsing, including missing abstracts, old-style IDs,
  duplicates and null titles; state changes and damaged storage; BibTeX
  escaping and key collisions; highlighting; address round trips.
- **End to end (Playwright):** search, filter, keep, let go, undo, export,
  reload and Back; each row of the error table; keyboard only; 320px width;
  axe checks on both pages in both themes. They use recorded responses and
  never call OpenAlex.
- **Live check:** `npm run check:api` makes one real request and verifies the
  reference case from goal 2. It is run by hand, not in CI.
- **By hand before release:** one pass with NVDA and Firefox.

## Delivery

- **Pull requests:** lint, type check, unit tests, build, end-to-end tests.
- **`main`:** the same checks, then deploy with GitHub's Pages actions.
- **Flask version:** tagged `v1-flask` at `aefbf47`, then `app/`, `run.py`,
  `requirements.txt`, `test_arxiv.py` and the Docker files are removed.
  Untracked local files (`.venv/`, `instance/`) are left alone.
- **README:** rewritten with the live link, a screenshot, setup, architecture
  and credits. It says that PaperSieve is not affiliated with arXiv or OpenAlex.

Only the owner does or approves these steps: pushing the tag and branch,
merging, setting Pages to "GitHub Actions", and updating the repository's
description and website link.

## Conventions

- Code, comments, interface, documentation and commit messages are in English.
- Interface text uses sentence case, plain verbs and no exclamation marks. An
  action keeps the same name everywhere: Keep, Kept.
- Comments explain why, not what. Exported functions have a short TSDoc comment
  when their name and types are not enough.
- TypeScript runs in strict mode without `any`. ESLint and Prettier decide
  style.
- Commits follow Conventional Commits, as the history already does.

## Left to the builder

- Exact spacing, type sizes and animation timing, within the rules above.
- File names and module boundaries inside each folder.
- How pages are rendered, as long as no framework is added.
- The three example searches, as long as each returns good results.
