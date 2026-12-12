import { isRecord } from "./guards.ts";

export interface Paper {
  /** Without a version, such as "1706.03762" or "hep-th/9901001". */
  arxivId: string;
  title: string;
  authors: string[];
  abstract: string | null;
  /** When the paper was posted to arXiv, read from its ID. */
  posted: { year: number; month: number };
  citations: number;
  retracted: boolean;
}

const YEAR_AND_MONTH = String.raw`\d{2}(?:0[1-9]|1[0-2])`;
const ARXIV_ID = String.raw`${YEAR_AND_MONTH}\.\d{4,5}|[a-z-]+(?:\.[A-Z]{2})?/${YEAR_AND_MONTH}\d{3}`;
const ARXIV_URL = new RegExp(
  String.raw`^https?://(?:www\.)?arxiv\.org/(?:abs|pdf)/(${ARXIV_ID})(?:v\d+)?(?:\.pdf)?$`,
);
const WHOLE_ARXIV_ID = new RegExp(`^(?:${ARXIV_ID})$`);

export function parseArxivId(url: string): string | null {
  return ARXIV_URL.exec(url)?.[1] ?? null;
}

export function isArxivId(value: unknown): value is string {
  return typeof value === "string" && WHOLE_ARXIV_ID.test(value);
}

/** Expects a valid ID: both the old and the new format start their number with YYMM. */
export function postedFromId(arxivId: string): { year: number; month: number } {
  const digits = arxivId.slice(arxivId.indexOf("/") + 1);
  const shortYear = Number(digits.slice(0, 2));
  // arXiv opened in 1991, so 91 to 99 can only mean the nineties.
  const year = shortYear >= 91 ? 1900 + shortYear : 2000 + shortYear;
  return { year, month: Number(digits.slice(2, 4)) };
}

export function abstractPageUrl(arxivId: string): string {
  return `https://arxiv.org/abs/${arxivId}`;
}

export function pdfUrl(arxivId: string): string {
  return `https://arxiv.org/pdf/${arxivId}`;
}

/** Checks a value read back from browser storage, which anything could have changed. */
export function isPaper(value: unknown): value is Paper {
  return (
    isRecord(value) &&
    isArxivId(value.arxivId) &&
    typeof value.title === "string" &&
    Array.isArray(value.authors) &&
    value.authors.every((author) => typeof author === "string") &&
    (value.abstract === null || typeof value.abstract === "string") &&
    isRecord(value.posted) &&
    typeof value.posted.year === "number" &&
    typeof value.posted.month === "number" &&
    typeof value.citations === "number" &&
    typeof value.retracted === "boolean"
  );
}
