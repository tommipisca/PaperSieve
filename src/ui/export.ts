import { toBibtex } from "../bibtex/bibtex.ts";
import type { Paper } from "../paper.ts";
import { h } from "./dom.ts";

export function downloadBibtex(papers: readonly Paper[]): void {
  const url = URL.createObjectURL(new Blob([toBibtex(papers)], { type: "application/x-bibtex" }));
  h("a", { href: url, download: "papersieve.bib" }).click();
  // The browser still has to read the file after the click returns.
  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 10_000);
}

/** Takes a function, because the list can change after the button is drawn. */
export function createExportButton(papers: () => readonly Paper[]): HTMLButtonElement {
  const button = h("button", { type: "button", class: "export" }, "Export .bib");
  button.addEventListener("click", () => {
    downloadBibtex(papers());
  });
  return button;
}
