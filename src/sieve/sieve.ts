import { isRecord } from "../guards.ts";
import { isArxivId, isPaper, type Paper } from "../paper.ts";

export type Verdict = "kept" | "let-go" | "unjudged";

export interface Sieve {
  verdict(arxivId: string): Verdict;
  /** Most recently kept first. */
  kept(): readonly Paper[];
  keep(paper: Paper): void;
  /** Takes a kept paper out of the list without letting it go. */
  remove(arxivId: string): void;
  letGo(arxivId: string): void;
  /** A paper that was kept before it was let go returns to its old place. */
  undoLetGo(arxivId: string): void;
  /** Calls the listener after every change, also from other tabs. */
  subscribe(listener: () => void): () => void;
  /** False while the browser refuses to store changes. */
  isSaving(): boolean;
}

interface KeptEntry {
  paper: Paper;
  keptAt: number;
}

interface State {
  /** Sorted by keptAt, latest first. */
  kept: KeptEntry[];
  letGo: Set<string>;
  /** Papers that were kept when they were let go, so that undo can restore them. */
  displaced: Map<string, KeptEntry>;
}

const STORAGE_KEY = "papersieve:sieve";
const VERSION = 1;

export function createSieve(
  storage: Storage | null,
  events: EventTarget = window,
  now: () => number = Date.now,
): Sieve {
  const listeners = new Set<() => void>();
  let saving = storage !== null;
  let state = load();

  function load(): State {
    const text = storage?.getItem(STORAGE_KEY) ?? null;
    if (text === null) return emptyState();
    const stored = parseState(text);
    if (stored) return stored;
    setAside(text);
    return emptyState();
  }

  /** Unreadable data may come from a newer version, so it is moved, not deleted. */
  function setAside(text: string): void {
    try {
      storage?.setItem(`${STORAGE_KEY}:unreadable-${now()}`, text);
      storage?.removeItem(STORAGE_KEY);
    } catch {
      // Storage is full or blocked: the next change finds that out and reports it.
    }
  }

  function save(): boolean {
    if (!storage) return false;
    try {
      const stored = {
        version: VERSION,
        kept: state.kept,
        letGo: [...state.letGo],
        displaced: [...state.displaced.values()],
      };
      storage.setItem(STORAGE_KEY, JSON.stringify(stored));
      return true;
    } catch {
      return false;
    }
  }

  function change(apply: (state: State) => void): void {
    // Another tab may have saved since the last read. After a failed save the
    // stored copy is the outdated one, so memory wins.
    if (saving) state = load();
    apply(state);
    saving = save();
    notify();
  }

  function notify(): void {
    for (const listener of listeners) listener();
  }

  events.addEventListener("storage", (event) => {
    const { key } = event as StorageEvent;
    // The key is null when the whole storage was cleared.
    if ((key !== STORAGE_KEY && key !== null) || !saving) return;
    state = load();
    notify();
  });

  return {
    verdict(arxivId) {
      if (state.letGo.has(arxivId)) return "let-go";
      return findKept(state, arxivId) ? "kept" : "unjudged";
    },

    kept: () => state.kept.map(({ paper }) => paper),

    keep(paper) {
      change((state) => {
        state.letGo.delete(paper.arxivId);
        state.displaced.delete(paper.arxivId);
        if (findKept(state, paper.arxivId)) return;
        // Always later than the newest entry, even if the clock was set back.
        const keptAt = Math.max(now(), (state.kept[0]?.keptAt ?? 0) + 1);
        insertKept(state, { paper, keptAt });
      });
    },

    remove(arxivId) {
      change((state) => {
        removeKept(state, arxivId);
      });
    },

    letGo(arxivId) {
      change((state) => {
        const entry = findKept(state, arxivId);
        if (entry) state.displaced.set(arxivId, entry);
        removeKept(state, arxivId);
        state.letGo.add(arxivId);
      });
    },

    undoLetGo(arxivId) {
      change((state) => {
        state.letGo.delete(arxivId);
        const entry = state.displaced.get(arxivId);
        state.displaced.delete(arxivId);
        if (entry && !findKept(state, arxivId)) insertKept(state, entry);
      });
    },

    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },

    isSaving: () => saving,
  };
}

function emptyState(): State {
  return { kept: [], letGo: new Set(), displaced: new Map() };
}

function findKept(state: State, arxivId: string): KeptEntry | undefined {
  return state.kept.find(({ paper }) => paper.arxivId === arxivId);
}

function removeKept(state: State, arxivId: string): void {
  state.kept = state.kept.filter(({ paper }) => paper.arxivId !== arxivId);
}

function insertKept(state: State, entry: KeptEntry): void {
  state.kept = [...state.kept, entry].sort((a, b) => b.keptAt - a.keptAt);
}

/** Returns null when the text as a whole is unusable; damaged entries are skipped. */
function parseState(text: string): State | null {
  let stored: unknown;
  try {
    stored = JSON.parse(text);
  } catch {
    return null;
  }
  if (!isRecord(stored) || stored.version !== VERSION) return null;
  const { kept, letGo, displaced } = stored;
  if (!Array.isArray(kept) || !Array.isArray(letGo)) return null;
  return {
    kept: kept.filter(isKeptEntry).sort((a, b) => b.keptAt - a.keptAt),
    letGo: new Set(letGo.filter(isArxivId)),
    displaced: new Map(
      (Array.isArray(displaced) ? displaced : [])
        .filter(isKeptEntry)
        .map((entry) => [entry.paper.arxivId, entry]),
    ),
  };
}

function isKeptEntry(value: unknown): value is KeptEntry {
  return isRecord(value) && typeof value.keptAt === "number" && isPaper(value.paper);
}
