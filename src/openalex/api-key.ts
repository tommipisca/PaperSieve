const STORAGE_KEY = "papersieve:openalex-key";
const PRINTABLE_ASCII = /^[!-~]+$/;

export function readApiKey(storage: Storage | null): string | null {
  return storage?.getItem(STORAGE_KEY) ?? null;
}

/** Returns false when the key cannot be a header value or was not stored. */
export function saveApiKey(storage: Storage | null, key: string): boolean {
  const trimmed = key.trim();
  if (!storage || !PRINTABLE_ASCII.test(trimmed)) return false;
  try {
    storage.setItem(STORAGE_KEY, trimmed);
    return true;
  } catch {
    return false;
  }
}

export function removeApiKey(storage: Storage | null): void {
  storage?.removeItem(STORAGE_KEY);
}
