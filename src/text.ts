/** Letters, digits and the marks that combine with them, in any script. */
export const WORD = /[\p{L}\p{N}\p{M}]+/gu;

// Letters that Unicode does not decompose into a base letter and a mark.
const BASE_LETTERS: Record<string, string> = { ł: "l", ø: "o", đ: "d", ß: "ss", æ: "ae", œ: "oe" };

/** Lower case without accents, so "Erdős" and "erdos" compare as equal. */
export function fold(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[łøđßæœ]/g, (letter) => BASE_LETTERS[letter] ?? letter);
}

export function words(text: string): string[] {
  return (text.match(WORD) ?? []).map(fold);
}
