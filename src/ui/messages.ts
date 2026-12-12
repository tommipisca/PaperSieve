import type { FailureKind } from "../openalex/client.ts";
import type { Paper } from "../paper.ts";
import type { Search } from "../search/search.ts";
import { h } from "./dom.ts";
import { createExportButton } from "./export.ts";
import { formatLimitReset } from "./format.ts";
import { createKeyForm } from "./key-form.ts";

export interface FailureContext {
  search: Search;
  now: Date;
  onRetry: () => void;
  onKeyChange: () => void;
}

export function noResults(): HTMLElement {
  return createMessage("No papers match this search. Try fewer words or another field.");
}

export function failure(kind: FailureKind, context: FailureContext): HTMLElement {
  switch (kind) {
    case "daily-limit": {
      const reset = formatLimitReset(context.now);
      return createMessage(
        `You've used today's free searches. They reset at ${reset}.`,
        h("p", {}, h("a", { href: arxivSearchUrl(context.search) }, "Search on arXiv instead")),
        h("p", {}, "To keep searching here, add your own OpenAlex key."),
        createKeyForm(context.onKeyChange),
      );
    }
    case "bad-key":
      return createMessage(
        "OpenAlex didn't accept your key. Check it or remove it.",
        createKeyForm(context.onKeyChange),
      );
    case "busy":
      return createMessage(
        "OpenAlex is busy right now. Try again in a moment.",
        createRetryButton(context.onRetry),
      );
    case "unavailable":
      return createMessage(
        "Couldn't reach OpenAlex. Check your connection and try again.",
        createRetryButton(context.onRetry),
      );
  }
}

function createRetryButton(onRetry: () => void): HTMLButtonElement {
  const button = h("button", { type: "button" }, "Try again");
  button.addEventListener("click", onRetry);
  return button;
}

/** Offers the export right there, because these papers exist only on this page. */
export function notSaving(papers: () => readonly Paper[]): HTMLElement {
  return h(
    "div",
    { class: "not-saving" },
    h("p", {}, "This browser isn't saving your kept papers. Export them before you leave."),
    createExportButton(papers),
  );
}

/** The first line takes focus, so that a screen reader starts from it. */
function createMessage(text: string, ...nextSteps: HTMLElement[]): HTMLElement {
  const lead = h("p", { class: "message-lead", tabindex: -1 }, text);
  return h("div", { class: "message" }, lead, ...nextSteps);
}

function arxivSearchUrl({ query, author }: Search): string {
  const params = new URLSearchParams({
    query: query || author,
    searchtype: query ? "all" : "author",
  });
  return `https://arxiv.org/search/?${params.toString()}`;
}
