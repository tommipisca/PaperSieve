import type { Verdict } from "../sieve/sieve.ts";
import { h, need } from "./dom.ts";

/** Draws one hole per result, in the order of the list, and sums them up in words. */
export function renderStrip(container: HTMLElement, verdicts: readonly Verdict[]): void {
  renderHoles(container, verdicts);
  const count = (wanted: Verdict) => verdicts.filter((verdict) => verdict === wanted).length;
  renderSummary(
    container,
    verdicts.length === 0
      ? ""
      : `${count("unjudged")} to judge, ${count("kept")} kept, ${count("let-go")} let go`,
  );
}

/** The sieve before any search: holes with nothing in them. */
export function renderEmptyStrip(container: HTMLElement, size: number): void {
  renderHoles(
    container,
    Array.from({ length: size }, () => "empty"),
  );
  renderSummary(container, "");
}

export function renderProgress(container: HTMLElement, message: string): void {
  renderSummary(container, message);
}

function renderHoles(container: HTMLElement, states: readonly (Verdict | "empty")[]): void {
  const holes = need(".holes", HTMLElement, container);
  // Reusing the holes lets CSS animate the one that changes.
  while (holes.children.length > states.length) holes.lastElementChild?.remove();
  states.forEach((state, index) => {
    const hole = holes.children[index] ?? holes.appendChild(h("span", { class: "hole" }));
    hole.setAttribute("data-state", state);
  });
}

function renderSummary(container: HTMLElement, text: string): void {
  need(".strip-summary", HTMLElement, container).textContent = text;
}
