import type { Paper } from "../paper.ts";

// The interface is in English, so numbers and dates are too, whatever the browser prefers.
const LOCALE = "en";
const NAMED_AUTHORS = 3;

const number = new Intl.NumberFormat(LOCALE);
const monthAndYear = new Intl.DateTimeFormat(LOCALE, {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

export function formatAuthors(authors: readonly string[]): string {
  if (authors.length === 0) return "Unknown authors";
  const others = authors.length - NAMED_AUTHORS;
  if (others > 0) {
    const named = authors.slice(0, NAMED_AUTHORS).join(", ");
    return `${named} and ${number.format(others)} ${others === 1 ? "other" : "others"}`;
  }
  return [authors.slice(0, -1).join(", "), authors.at(-1)].filter(Boolean).join(" and ");
}

export function formatPosted({ year, month }: Paper["posted"]): string {
  return `Posted ${monthAndYear.format(Date.UTC(year, month - 1))}`;
}

export function formatCitations(count: number): string {
  if (count === 0) return "not cited yet";
  if (count === 1) return "cited once";
  return `cited ${number.format(count)} times`;
}

export function formatCount(total: number): string {
  return `${number.format(total)} ${total === 1 ? "paper" : "papers"}`;
}

/** The clock time at which OpenAlex renews its daily budget: the next midnight UTC. */
export function formatLimitReset(now: Date, timeZone?: string): string {
  const reset = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1);
  return new Intl.DateTimeFormat(LOCALE, {
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    ...(timeZone && { timeZone }),
  }).format(reset);
}
