import type { Paper } from "../paper.ts";
import type { Sieve, Verdict } from "../sieve/sieve.ts";
import { announce } from "./announce.ts";
import { h } from "./dom.ts";
import { createPaperItem } from "./paper-item.ts";

export interface JudgedList {
  render(papers: readonly Paper[], query: string): void;
  /** Brings the papers on screen in line with the sieve, touching only those that changed. */
  update(): void;
  /** In the order of the list. */
  verdicts(): Verdict[];
}

interface Row {
  paper: Paper;
  verdict: Verdict;
  item: HTMLLIElement;
  /** Where focus goes when the row is redrawn under it. */
  mainButton: HTMLButtonElement;
  keepButton: HTMLButtonElement | null;
}

export function createJudgedList(list: HTMLOListElement, sieve: Sieve): JudgedList {
  let rows: Row[] = [];
  let query = "";

  function createRow(paper: Paper): Row {
    const verdict = sieve.verdict(paper.arxivId);
    if (verdict === "let-go") {
      const undo = createButton("Undo", paper, () => {
        sieve.undoLetGo(paper.arxivId);
        announce(`Restored: ${paper.title}`);
      });
      const item = createLetGoItem(paper, undo);
      return { paper, verdict, item, mainButton: undo, keepButton: null };
    }

    const keep = createButton("Keep", paper, () => {
      if (sieve.verdict(paper.arxivId) === "kept") {
        sieve.remove(paper.arxivId);
        announce(`Removed: ${paper.title}`);
      } else {
        sieve.keep(paper);
        announce(`Kept: ${paper.title}`);
      }
    });
    keep.classList.add("keep");
    keep.ariaPressed = String(verdict === "kept");
    const letGo = createButton("Let go", paper, () => {
      sieve.letGo(paper.arxivId);
      announce(`Let go: ${paper.title}`);
    });
    const item = createPaperItem(paper, { query, actions: [keep, letGo] });
    return { paper, verdict, item, mainButton: letGo, keepButton: keep };
  }

  function updateRow(row: Row): Row {
    const verdict = sieve.verdict(row.paper.arxivId);
    if (verdict === row.verdict) return row;
    if (verdict !== "let-go" && row.keepButton) {
      // Kept or not, the paper looks the same: an open abstract stays open.
      row.keepButton.ariaPressed = String(verdict === "kept");
      return { ...row, verdict };
    }
    const next = createRow(row.paper);
    const hadFocus = row.item.contains(document.activeElement);
    row.item.replaceWith(next.item);
    if (hadFocus) next.mainButton.focus();
    return next;
  }

  return {
    render(papers, newQuery) {
      query = newQuery;
      rows = papers.map(createRow);
      list.replaceChildren(...rows.map(({ item }) => item));
    },
    update() {
      rows = rows.map(updateRow);
    },
    verdicts: () => rows.map(({ verdict }) => verdict),
  };
}

function createLetGoItem(paper: Paper, undo: HTMLButtonElement): HTMLLIElement {
  return h("li", { class: "let-go" }, h("p", {}, `Let go: ${paper.title}`), undo);
}

/** The label starts with the visible text, so voice control users can say what they see. */
export function createButton(action: string, paper: Paper, onClick: () => void): HTMLButtonElement {
  const button = h("button", { type: "button", "aria-label": `${action}: ${paper.title}` }, action);
  button.addEventListener("click", onClick);
  return button;
}
