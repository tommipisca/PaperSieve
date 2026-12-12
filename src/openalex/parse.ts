import { isRecord } from "../guards.ts";
import { parseArxivId, postedFromId, type Paper } from "../paper.ts";

export interface SearchResult {
  total: number;
  papers: Paper[];
}

/** Throws a TypeError when the response does not have the expected shape. */
export function parseResponse(json: unknown): SearchResult {
  const response = isRecord(json) ? json : {};
  const meta = isRecord(response.meta) ? response.meta : {};
  const { results } = response;
  if (typeof meta.count !== "number" || !Array.isArray(results)) {
    throw new TypeError("OpenAlex sent a response without a count or a list of results");
  }

  const papers = new Map<string, Paper>();
  for (const work of results) {
    const paper = parseWork(work);
    if (!paper) continue;
    const known = papers.get(paper.arxivId);
    if (known) known.citations = Math.max(known.citations, paper.citations);
    else papers.set(paper.arxivId, paper);
  }
  return { total: meta.count, papers: [...papers.values()] };
}

function parseWork(work: unknown): Paper | null {
  if (!isRecord(work)) return null;
  const arxivId = findArxivId(work.locations);
  const title = cleanText(work.title);
  if (!arxivId || !title) return null;
  return {
    arxivId,
    title,
    authors: parseAuthors(work.authorships),
    abstract: rebuildAbstract(work.abstract_inverted_index),
    posted: postedFromId(arxivId),
    citations: typeof work.cited_by_count === "number" ? work.cited_by_count : 0,
    retracted: work.is_retracted === true,
  };
}

function findArxivId(locations: unknown): string | null {
  for (const location of asArray(locations)) {
    if (!isRecord(location) || typeof location.landing_page_url !== "string") continue;
    const arxivId = parseArxivId(location.landing_page_url);
    if (arxivId) return arxivId;
  }
  return null;
}

/**
 * Prefers the name printed on the paper to OpenAlex's normalized profile name,
 * because citations should match the paper.
 */
function parseAuthors(authorships: unknown): string[] {
  return asArray(authorships).flatMap((authorship) => {
    if (!isRecord(authorship)) return [];
    const profile = isRecord(authorship.author) ? authorship.author : {};
    const name =
      givenNameFirst(cleanText(authorship.raw_author_name)) || cleanText(profile.display_name);
    return name ? [name] : [];
  });
}

const NAME_SUFFIX = /^(?:jr|sr|ii|iii|iv)\.?$/i;

function givenNameFirst(name: string): string {
  const [family, given, ...rest] = name.split(",").map((part) => part.trim());
  if (!family || !given || rest.length > 0 || NAME_SUFFIX.test(given)) return name;
  return `${given} ${family}`;
}

/** OpenAlex publishes abstracts as a map from each word to its positions. */
function rebuildAbstract(index: unknown): string | null {
  if (!isRecord(index)) return null;
  const words: string[] = [];
  for (const [word, positions] of Object.entries(index)) {
    for (const position of asArray(positions)) {
      if (typeof position === "number") words[position] = word;
    }
  }
  return cleanText(words.filter(Boolean).join(" ")) || null;
}

const LINE_BREAK = /<\/?(?:br|p|jats:p|jats:title)(?:\s[^<>]*)?\/?>/gi;
const MARKUP =
  /<\/?(?:i|b|u|em|strong|sub|sup|scp|span|math|inline-formula|tex-math|(?:jats|mml):[a-z-]+)(?:\s[^<>]*)?\/?>/gi;
const ENTITY = /&(?:(amp|lt|gt|quot|apos|nbsp)|#(\d{1,7})|#x([\da-f]{1,6}));/gi;
const NAMED_ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
};

/**
 * Removes the markup publishers leave in titles and abstracts. Only known tags
 * go, because "a < b" is common in these texts.
 */
function cleanText(value: unknown): string {
  if (typeof value !== "string") return "";
  // Twice, because some publishers escape their tags.
  return removeMarkup(decodeEntities(removeMarkup(value)))
    .replace(/\s+/g, " ")
    .trim();
}

function removeMarkup(text: string): string {
  return text.replace(LINE_BREAK, " ").replace(MARKUP, "");
}

function decodeEntities(text: string): string {
  return text.replace(ENTITY, (entity, name?: string, decimal?: string, hex?: string) => {
    if (name) return NAMED_ENTITIES[name.toLowerCase()] ?? entity;
    const codePoint = decimal ? Number(decimal) : parseInt(hex ?? "", 16);
    return codePoint > 0 && codePoint <= 0x10ffff ? String.fromCodePoint(codePoint) : entity;
  });
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}
