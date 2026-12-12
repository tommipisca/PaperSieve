import { splitMatches } from "../highlight/highlight.ts";
import { abstractPageUrl, pdfUrl, type Paper } from "../paper.ts";
import { h } from "./dom.ts";
import { formatAuthors, formatCitations, formatPosted } from "./format.ts";

export interface PaperItemOptions {
  /** Its words are highlighted in the title and the abstract. */
  query: string;
  actions: readonly HTMLElement[];
  /** One level below the heading that introduces the list. */
  heading?: "h2" | "h3";
}

export function createPaperItem(
  paper: Paper,
  { query, actions, heading = "h3" }: PaperItemOptions,
): HTMLLIElement {
  const facts = `${formatPosted(paper.posted)}, ${formatCitations(paper.citations)}`;
  return h(
    "li",
    { class: "paper" },
    h(
      heading,
      { class: "paper-title" },
      h("a", { href: abstractPageUrl(paper.arxivId) }, ...highlight(paper.title, query)),
    ),
    h("p", { class: "authors" }, formatAuthors(paper.authors)),
    h(
      "p",
      { class: "facts" },
      ...(paper.retracted ? [h("strong", { class: "retracted" }, "Retracted"), " "] : []),
      facts,
    ),
    createAbstract(paper, query),
    h(
      "div",
      { class: "actions" },
      ...actions,
      h("a", { href: pdfUrl(paper.arxivId), "aria-label": `PDF: ${paper.title}` }, "PDF"),
    ),
  );
}

/** The label starts with the visible text, so voice control users can say what they see. */
export function createPaperButton(
  action: string,
  paper: Paper,
  onClick: () => void,
): HTMLButtonElement {
  const button = h("button", { type: "button", "aria-label": `${action}: ${paper.title}` }, action);
  button.addEventListener("click", () => {
    // Safari leaves focus behind on a click, and the next focus depends on this one.
    button.focus();
    onClick();
  });
  return button;
}

function highlight(text: string, query: string): (Node | string)[] {
  return splitMatches(text, query).map((part) =>
    part.match ? h("mark", {}, part.text) : part.text,
  );
}

function createAbstract(paper: Paper, query: string): HTMLElement {
  if (paper.abstract === null) {
    return h(
      "p",
      { class: "no-abstract" },
      "No abstract available here. ",
      h("a", { href: abstractPageUrl(paper.arxivId) }, "Read it on arXiv"),
      ".",
    );
  }
  const id = `abstract-${paper.arxivId}`;
  const text = h("p", { class: "abstract-text", id }, ...highlight(paper.abstract, query));
  const button = h(
    "button",
    {
      type: "button",
      class: "unfold",
      "aria-expanded": "false",
      "aria-controls": id,
      "aria-label": `Read full abstract: ${paper.title}`,
      hidden: true,
    },
    "Read full abstract",
  );
  button.addEventListener("click", () => {
    const expanded = button.getAttribute("aria-expanded") !== "true";
    button.setAttribute("aria-expanded", String(expanded));
  });
  overflowObserver.observe(text);
  return h("div", { class: "abstract" }, text, button);
}

/** Only an abstract that does not fit needs a button to open it. */
function updateButton(text: Element): void {
  const button = text.nextElementSibling;
  if (!(button instanceof HTMLButtonElement)) return;
  // An open abstract always fits, so its button has to stay.
  if (button.getAttribute("aria-expanded") === "true") return;
  button.hidden = text.scrollHeight <= text.clientHeight + 1;
}

const overflowObserver = new ResizeObserver((entries) => {
  for (const { target } of entries) updateButton(target);
});

// The web font can change how many lines a text takes without resizing its box.
document.fonts.addEventListener("loadingdone", () => {
  document.querySelectorAll(".abstract-text").forEach(updateButton);
});
