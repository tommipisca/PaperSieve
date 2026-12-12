import { readApiKey } from "../openalex/api-key.ts";
import { createClient, OpenAlexError } from "../openalex/client.ts";
import { FIELDS } from "../openalex/fields.ts";
import type { SearchResult } from "../openalex/parse.ts";
import {
  cleanQuery,
  effectiveSort,
  isRunnable,
  MAX_PAGE,
  PAGE_SIZE,
  readSearch,
  writeSearch,
  type Search,
} from "../search/search.ts";
import { createSieve } from "../sieve/sieve.ts";
import { openStorage } from "../storage.ts";
import { announce } from "./announce.ts";
import { h, need } from "./dom.ts";
import { formatCount } from "./format.ts";
import { createJudgedList } from "./judged-list.ts";
import { renderKeptCount, renderTray } from "./kept-tray.ts";
import { createKeyForm } from "./key-form.ts";
import { failure, noResults, notSaving } from "./messages.ts";
import { renderEmptyStrip, renderProgress, renderStrip } from "./sieve-strip.ts";

const PROGRESS_DELAY_MS = 400;

const form = need("#search-form", HTMLFormElement);
const queryInput = need("#q", HTMLInputElement);
const authorInput = need("#author", HTMLInputElement);
const fieldSelect = need("#field", HTMLSelectElement);
const sortSelect = need("#sort", HTMLSelectElement);
const relevanceOption = need("option[value='relevance']", HTMLOptionElement, sortSelect);
const searchError = need("#search-error", HTMLElement);
const strip = need("#strip", HTMLElement);
const tray = need("#tray", HTMLElement);
const storageWarning = need("#storage-warning", HTMLElement);
const keySettings = need("#key-settings", HTMLDetailsElement);
const message = need("#message", HTMLElement);
const results = need("#results", HTMLElement);
const resultCount = need("#result-count", HTMLElement);
const resultsNote = need("#results-note", HTMLElement);
const paperList = need("#papers", HTMLOListElement);
const pages = need("#pages", HTMLElement);

const localStore = openStorage("localStorage");
const client = createClient({
  cache: openStorage("sessionStorage"),
  apiKey: () => readApiKey(localStore),
});
const sieve = createSieve(localStore);
const judgedList = createJudgedList(paperList, sieve);

let running = new AbortController();

/** Shows a search, replacing whichever one is still running. */
async function show(search: Search, { moveFocus }: { moveFocus: boolean }): Promise<void> {
  running.abort();
  running = new AbortController();
  const { signal } = running;

  fillForm(search);
  if (!isRunnable(search)) {
    finishLoading();
    document.title = "PaperSieve";
    changeView("home", signal, () => {
      results.hidden = true;
      message.replaceChildren();
      renderEmptyStrip(strip, PAGE_SIZE);
    });
    return;
  }

  document.title = `${search.query || search.author} - PaperSieve`;
  results.ariaBusy = "true";
  const progress = setTimeout(() => {
    renderProgress(strip, "Searching…");
    announce("Searching…");
  }, PROGRESS_DELAY_MS);
  signal.addEventListener("abort", () => {
    clearTimeout(progress);
  });

  try {
    const result = await client.search(search, signal);
    // A cached answer arrives even when the search was replaced.
    if (signal.aborted) return;
    if (result.papers.length === 0) {
      showMessage(noResults(), signal, moveFocus);
      return;
    }
    changeView("results", signal, () => {
      message.replaceChildren();
      renderResults(search, result);
      finishLoading();
      if (moveFocus) resultCount.focus();
    });
    announce(formatCount(result.total));
  } catch (error) {
    if (signal.aborted) return;
    if (!(error instanceof OpenAlexError)) throw error;
    const searchAgain = () => void show(search, { moveFocus: true });
    const content = failure(error.kind, {
      search,
      now: new Date(),
      onRetry: searchAgain,
      onKeyChange: () => {
        renderKeySettings();
        searchAgain();
      },
    });
    showMessage(content, signal, moveFocus);
  } finally {
    clearTimeout(progress);
  }
}

/** Takes the place of the results; the kept papers stay where they are. */
function showMessage(content: HTMLElement, signal: AbortSignal, moveFocus: boolean): void {
  const lead = need(".message-lead", HTMLElement, content);
  changeView("results", signal, () => {
    results.hidden = true;
    judgedList.render([], "");
    message.replaceChildren(content);
    finishLoading();
    if (moveFocus) lead.focus();
  });
  announce(lead.textContent);
}

function finishLoading(): void {
  results.ariaBusy = null;
  renderStrip(strip, judgedList.verdicts());
}

function renderResults(search: Search, { total, papers }: SearchResult): void {
  resultCount.textContent = formatCount(total);
  resultsNote.hidden = search.sort !== "newest";
  resultsNote.textContent = "Newest shows preprints without a journal version.";
  judgedList.render(papers, cleanQuery(search.query));
  renderPages(search, total);
  results.hidden = false;
}

function renderPages(search: Search, total: number): void {
  const last = Math.min(Math.ceil(total / PAGE_SIZE), MAX_PAGE);
  const link = (label: string, page: number) =>
    h("a", { href: addressOf({ ...search, page }) }, label);
  pages.hidden = last <= 1;
  pages.replaceChildren(
    ...(search.page > 1 ? [link("Previous", search.page - 1)] : []),
    h("span", {}, `Page ${search.page} of ${last}`),
    ...(search.page < last ? [link("Next", search.page + 1)] : []),
  );
}

/** Animates the change between home and results; every other update is immediate. */
function changeView(view: "home" | "results", signal: AbortSignal, update: () => void): void {
  const apply = () => {
    // A transition updates the page a moment later, when another search may have started.
    if (signal.aborted) return;
    document.body.dataset.view = view;
    update();
  };
  const sameView = document.body.dataset.view === view;
  if (sameView || !("startViewTransition" in document) || prefersReducedMotion()) {
    apply();
  } else {
    // Rejects when the next transition cuts this one short, which is fine.
    document.startViewTransition(apply).ready.catch(() => undefined);
  }
}

function prefersReducedMotion(): boolean {
  return matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function fillForm(search: Search): void {
  clearSearchError();
  queryInput.value = search.query;
  authorInput.value = search.author;
  fieldSelect.value = search.field ?? "";
  relevanceOption.disabled = isRunnable(search) && cleanQuery(search.query) === "";
  sortSelect.value = effectiveSort(isRunnable(search) ? search : { ...search, query: "-" });
}

function readForm(): Search {
  const params = new URLSearchParams();
  for (const [name, value] of new FormData(form)) {
    if (typeof value === "string") params.set(name, value);
  }
  const search = readSearch(params);
  // "Most cited" was selected for the visitor, because relevance was not available.
  const sortWasForced = relevanceOption.disabled && search.sort === "cited";
  return sortWasForced ? { ...search, sort: "relevance" } : search;
}

function addressOf(search: Search): string {
  return `?${writeSearch(search).toString()}`;
}

function go(search: Search, options: { moveFocus: boolean }): void {
  const address = addressOf(search);
  if (address !== location.search) history.pushState(null, "", address);
  void show(search, options);
}

function submit(options: { moveFocus: boolean }): void {
  const search = readForm();
  if (isRunnable(search)) {
    go(search, options);
    return;
  }
  searchError.textContent = "Enter a keyword or an author.";
  searchError.hidden = false;
  queryInput.ariaInvalid = "true";
  queryInput.focus();
}

function clearSearchError(): void {
  searchError.hidden = true;
  searchError.textContent = "";
  queryInput.ariaInvalid = null;
}

fieldSelect.append(...FIELDS.map(({ id, label }) => h("option", { value: id }, label)));

function renderVerdicts(): void {
  judgedList.update();
  if (document.body.dataset.view === "results") renderStrip(strip, judgedList.verdicts());
  renderTray(tray, sieve.kept());
  renderKeptCount(sieve.kept().length);
  renderStorageWarning();
}

function renderStorageWarning(): void {
  const needed = !sieve.isSaving() && sieve.kept().length > 0;
  if (!needed) storageWarning.replaceChildren();
  else if (!storageWarning.hasChildNodes()) {
    storageWarning.append(notSaving(() => sieve.kept()));
  }
}

function renderKeySettings(): void {
  keySettings.querySelector(".key-form")?.remove();
  keySettings.append(
    createKeyForm(() => {
      // A failed search may work now; one that worked is left alone.
      if (message.hasChildNodes()) void show(searchInAddress(), { moveFocus: true });
    }),
  );
}

sieve.subscribe(renderVerdicts);
renderVerdicts();
renderKeySettings();

form.addEventListener("submit", (event) => {
  event.preventDefault();
  submit({ moveFocus: true });
});

for (const input of [queryInput, authorInput]) input.addEventListener("input", clearSearchError);

for (const select of [fieldSelect, sortSelect]) {
  select.addEventListener("change", () => {
    if (document.body.dataset.view === "results") submit({ moveFocus: false });
  });
}

// Example searches and page links are real links: opening them in a new tab works.
document.addEventListener("click", (event) => {
  const link = event.target instanceof Element ? event.target.closest("a[href^='?']") : null;
  const opensElsewhere =
    event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey;
  if (!(link instanceof HTMLAnchorElement) || opensElsewhere) return;
  event.preventDefault();
  go(readSearch(new URL(link.href).searchParams), { moveFocus: true });
});

// Firefox leaves a focused control where it is when only part of it shows, even if the sticky sieve
// covers the rest. Keyboard only: scrolling under a pressed mouse button would lose the click.
results.addEventListener("focusin", ({ target }) => {
  if (target instanceof Element && target.matches(":focus-visible")) {
    target.scrollIntoView({ block: "nearest" });
  }
});

window.addEventListener("popstate", () => {
  void show(searchInAddress(), { moveFocus: false });
});

function searchInAddress(): Search {
  return readSearch(new URLSearchParams(location.search));
}

void show(searchInAddress(), { moveFocus: false });
