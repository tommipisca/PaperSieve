# PaperSieve

Search arXiv papers, keep the ones worth reading and let the rest go.

**[Open PaperSieve](https://tommipisca.github.io/PaperSieve/)**

![Search results for "attention is all you need": two papers are kept, one is let go, and a row of dots shows the state of each result](docs/screenshot.png)

## How it works

1. **Search** by keyword, author or both, and narrow the results to one field.
2. **Judge** each paper from its abstract, with the words you searched for highlighted. **Keep** puts it in your list; **Let go** folds it away, and it stays folded in later searches until you press **Undo**.
3. **Export** what you kept as a `.bib` file for Zotero, Mendeley or LaTeX.

The row of dots is the sieve: one dot for each paper on the page. Gold dots are kept, empty ones are let go, and white ones are still to judge.

A search is an ordinary address, so you can bookmark it, share it or go back to it.

## Your data

- Kept and let go papers are stored in your browser only. There is no account and no server behind PaperSieve. Browsers may clear this storage over time, so export your list to keep a copy.
- Your searches go directly from your browser to [OpenAlex](https://openalex.org), which finds the papers. No other site is contacted until you follow a link.

## Limits

- OpenAlex gives each network address about 100 free searches a day. When they run out, PaperSieve says when they return and links to the same search on arXiv. You can also add your own OpenAlex key: it stays in your browser and is sent only to OpenAlex.
- The newest papers can take a while to reach OpenAlex, and some have no abstract there.
- PaperSieve shows up to 10,000 results for each search.

## Development

You need [Node.js](https://nodejs.org) 24.15 or later.

```bash
git clone https://github.com/tommipisca/PaperSieve.git
cd PaperSieve
npm install
npm run dev
```

| Command             | What it does                                                           |
| ------------------- | ---------------------------------------------------------------------- |
| `npm run dev`       | Starts a local server that reloads on every change                     |
| `npm run check`     | Checks formatting, lint and types, runs the unit tests and builds      |
| `npm run test:e2e`  | Tests the built site in Chromium, Firefox and WebKit                   |
| `npm run check:api` | Runs one real search, to check that OpenAlex still answers as expected |

Before the first `npm run test:e2e`, download the browsers with `npx playwright install`.

### Architecture

PaperSieve is a static site written in TypeScript, with no framework. Vite builds two pages: `index.html` for searching and `kept.html` for the kept papers.

| Path             | Contents                                                             |
| ---------------- | -------------------------------------------------------------------- |
| `src/search/`    | What a search is, and how it is read from and written to the address |
| `src/openalex/`  | Requests to OpenAlex, its responses, its errors and the personal key |
| `src/sieve/`     | Kept and let go papers, saved in the browser and shared between tabs |
| `src/bibtex/`    | The `.bib` export                                                    |
| `src/highlight/` | Which words of a text match the search                               |
| `src/ui/`        | Everything that touches the page                                     |
| `tests/e2e/`     | Browser tests, run against recorded OpenAlex responses               |

Only `src/ui/` touches the page, so the rest is tested without a browser. Text from OpenAlex always enters the page as text, never as HTML, and a content security policy blocks every connection except the one to OpenAlex.

Every push is checked by [a workflow](.github/workflows/site.yml), which also publishes `main` to GitHub Pages.

### The Flask version

PaperSieve began as a Flask app. That version is kept under the [`v1-flask`](https://github.com/tommipisca/PaperSieve/tree/v1-flask) tag.

## Contributing

Issues, suggestions and pull requests are welcome.

## Credits

Paper data comes from [OpenAlex](https://openalex.org), and the papers themselves are on [arXiv](https://arxiv.org). The typefaces are [Bricolage Grotesque](https://github.com/ateliertriay/bricolage) and [STIX Two Text](https://github.com/stipub/stixfonts), both under the SIL Open Font License.

PaperSieve is not affiliated with arXiv or OpenAlex.

## License

[MIT](LICENSE)
