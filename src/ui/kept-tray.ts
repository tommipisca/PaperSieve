import { abstractPageUrl, type Paper } from "../paper.ts";
import { h } from "./dom.ts";
import { createExportButton } from "./export.ts";

const TRAY_SIZE = 8;

export function renderTray(container: HTMLElement, papers: readonly Paper[]): void {
  container.replaceChildren(h("h2", {}, "Kept papers"), ...createContent(papers));
}

function createContent(papers: readonly Paper[]): HTMLElement[] {
  if (papers.length === 0) return [h("p", {}, "Papers you keep appear here.")];
  const items = papers
    .slice(0, TRAY_SIZE)
    .map((paper) => h("li", {}, h("a", { href: abstractPageUrl(paper.arxivId) }, paper.title)));
  return [
    h("ol", {}, ...items),
    ...(papers.length > TRAY_SIZE
      ? [h("p", {}, h("a", { href: "kept.html" }, `See all ${papers.length}`))]
      : []),
    createExportButton(() => papers),
  ];
}

export function renderKeptCount(count: number): void {
  for (const element of document.querySelectorAll("[data-kept-count]")) {
    element.textContent = String(count);
  }
}
