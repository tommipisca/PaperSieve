import { fold, WORD, words } from "../text.ts";

export interface TextPart {
  text: string;
  match: boolean;
}

const COMMON_WORDS = new Set("a an the of in on for to and or is are all you with".split(" "));
/** Shorter query words would match the start of too many unrelated words. */
const MIN_PREFIX_LENGTH = 3;

/**
 * Splits a text around the words that match the query. Joining the parts gives
 * the original text back.
 */
export function splitMatches(text: string, query: string): TextPart[] {
  const allWords = words(query);
  const telling = allWords.filter((word) => !COMMON_WORDS.has(word));
  const wanted = telling.length > 0 ? telling : allWords;

  const parts: TextPart[] = [];
  let end = 0;
  for (const { 0: word, index } of text.matchAll(WORD)) {
    if (!isWanted(fold(word), wanted)) continue;
    if (index > end) parts.push({ text: text.slice(end, index), match: false });
    parts.push({ text: word, match: true });
    end = index + word.length;
  }
  if (end < text.length) parts.push({ text: text.slice(end), match: false });
  return parts;
}

function isWanted(word: string, wanted: readonly string[]): boolean {
  return wanted.some((each) =>
    each.length < MIN_PREFIX_LENGTH ? word === each : word.startsWith(each),
  );
}
