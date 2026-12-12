import { abstractPageUrl, type Paper } from "../paper.ts";
import { words } from "../text.ts";

/** Writes one @misc entry per paper, in the given order. */
export function toBibtex(papers: readonly Paper[]): string {
  const usedKeys = new Set<string>();
  return papers.map((paper) => toEntry(paper, uniqueKey(paper, usedKeys))).join("\n");
}

function toEntry(paper: Paper, key: string): string {
  const fields: [name: string, value: string][] = [["title", escape(paper.title)]];
  if (paper.authors.length > 0) {
    fields.push(["author", paper.authors.map(formatAuthor).join(" and ")]);
  }
  fields.push(
    ["year", String(paper.posted.year)],
    ["eprint", paper.arxivId],
    ["archivePrefix", "arXiv"],
    ["url", abstractPageUrl(paper.arxivId)],
  );
  const lines = fields.map(([name, value]) => `  ${name} = {${value}}`);
  return `@misc{${key},\n${lines.join(",\n")}\n}\n`;
}

/** BibTeX splits the author list at every "and" outside braces. */
function formatAuthor(name: string): string {
  const escaped = escape(name);
  return /\band\b/i.test(name) ? `{${escaped}}` : escaped;
}

const SKIPPED_TITLE_WORDS = new Set("a an the on of in for to and is are with from".split(" "));

function uniqueKey(paper: Paper, usedKeys: Set<string>): string {
  const base = baseKey(paper);
  let key = base;
  for (let copy = 0; usedKeys.has(key); copy += 1) key = base + letters(copy);
  usedKeys.add(key);
  return key;
}

function baseKey({ authors, posted, title }: Paper): string {
  const [author = ""] = authors;
  const familyName = author.includes(",") ? author.split(",")[0] : author.split(" ").at(-1);
  const titleWords = keyWords(title);
  const titleWord = titleWords.find((word) => !SKIPPED_TITLE_WORDS.has(word)) ?? titleWords[0];
  const name = keyWords(familyName ?? "").join("") || "anonymous";
  return `${name}${posted.year}${titleWord ?? ""}`;
}

/** Keys are limited to ASCII, which every BibTeX tool accepts. */
function keyWords(text: string): string[] {
  return words(text)
    .map((word) => word.replace(/[^a-z0-9]/g, ""))
    .filter(Boolean);
}

/** 0 is "a", 25 is "z", 26 is "aa", like spreadsheet columns. */
function letters(index: number): string {
  const last = String.fromCharCode(97 + (index % 26));
  return index < 26 ? last : letters(Math.floor(index / 26) - 1) + last;
}

// Display math comes first, otherwise "$$" would read as empty inline math.
const MATH = /(\$\$[^$]+\$\$|\$[^$]+\$)/;

/** Escapes LaTeX's special characters, but leaves math as the authors wrote it. */
function escape(text: string): string {
  return balanceBraces(text)
    .split(MATH)
    .map((part, index) => (index % 2 === 1 ? part : escapeProse(part)))
    .join("");
}

const REPLACEMENTS: Record<string, string> = {
  "\\": "\\textbackslash{}",
  "~": "\\textasciitilde{}",
  "^": "\\textasciicircum{}",
};

function escapeProse(text: string): string {
  // The first alternative skips commands, accents and characters that are already escaped.
  return text.replace(/\\[a-zA-Z&%$#_{}"'`^~=.]|[\\&%$#_~^]/g, (match) =>
    match.length > 1 ? match : (REPLACEMENTS[match] ?? `\\${match}`),
  );
}

/** An unmatched brace would break the whole file, so it is removed. */
function balanceBraces(text: string): string {
  const unmatched = new Set<number>();
  const open: number[] = [];
  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];
    if (character === "\\") index += 1;
    else if (character === "{") open.push(index);
    else if (character === "}" && open.pop() === undefined) unmatched.add(index);
  }
  for (const index of open) unmatched.add(index);
  return text
    .split("")
    .filter((_, index) => !unmatched.has(index))
    .join("");
}
