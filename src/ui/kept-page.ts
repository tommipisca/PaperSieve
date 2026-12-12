import { createSieve } from "../sieve/sieve.ts";
import { openStorage } from "../storage.ts";
import { announce } from "./announce.ts";
import { h, need } from "./dom.ts";
import { createExportButton } from "./export.ts";
import { renderKeptCount } from "./kept-tray.ts";
import { createPaperButton, createPaperItem } from "./paper-item.ts";

const heading = need("h1", HTMLElement);
const intro = need("#kept-intro", HTMLElement);
const list = need("#papers", HTMLOListElement);

const sieve = createSieve(openStorage("localStorage"));

interface Row {
  arxivId: string;
  item: HTMLLIElement;
  removeButton: HTMLButtonElement;
}

let rows: Row[] = [];

function createRows(): Row[] {
  return sieve.kept().map((paper) => {
    const removeButton = createPaperButton("Remove", paper, () => {
      sieve.remove(paper.arxivId);
      announce(`Removed: ${paper.title}`);
    });
    const item = createPaperItem(paper, { query: "", actions: [removeButton], heading: "h2" });
    return { arxivId: paper.arxivId, item, removeButton };
  });
}

function update(): void {
  const kept = sieve.kept().map(({ arxivId }) => arxivId);
  const focused = rows.findIndex(({ item }) => item.contains(document.activeElement));

  const left = rows.filter(({ arxivId }) => kept.includes(arxivId));
  if (left.map(({ arxivId }) => arxivId).join() === kept.join()) {
    // Only removals: the other papers stay as they are, with their abstracts open.
    for (const row of rows) if (!left.includes(row)) row.item.remove();
    rows = left;
  } else {
    rows = createRows();
    list.replaceChildren(...rows.map(({ item }) => item));
  }

  renderIntro(kept.length);
  renderKeptCount(kept.length);
  if (focused !== -1 && !list.contains(document.activeElement)) {
    (rows[Math.min(focused, rows.length - 1)]?.removeButton ?? heading).focus();
  }
}

function renderIntro(count: number): void {
  if (count === 0) {
    intro.replaceChildren(
      h(
        "p",
        {},
        "No kept papers yet. ",
        h("a", { href: "./" }, "Search arXiv"),
        " and press Keep on the ones worth reading.",
      ),
    );
  } else if (!intro.querySelector("button")) {
    intro.replaceChildren(
      h(
        "p",
        {},
        "Saved in this browser only, which may clear it over time. Export to keep a copy.",
      ),
      createExportButton(() => sieve.kept()),
    );
  }
}

sieve.subscribe(update);
update();
