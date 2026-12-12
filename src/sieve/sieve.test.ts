import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Paper } from "../paper.ts";
import { createSieve } from "./sieve.ts";

const KEY = "papersieve:sieve";

function paper(number: number): Paper {
  return {
    arxivId: `2001.0000${number}`,
    title: `Paper ${number}`,
    authors: ["Ada Lovelace"],
    abstract: "Text",
    posted: { year: 2020, month: 1 },
    citations: number,
    retracted: false,
  };
}

const [one, two, three] = [paper(1), paper(2), paper(3)];

/** A sieve with its own event target, like a separate browser tab. */
function openTab(storage: Storage | null = localStorage) {
  const events = new EventTarget();
  const sieve = createSieve(storage, events, () => 1000);
  return { events, sieve };
}

function blockWrites() {
  return vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new DOMException("full", "QuotaExceededError");
  });
}

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("keeping", () => {
  it("survives closing the browser", () => {
    openTab().sieve.keep(one);
    const { sieve } = openTab();
    expect(sieve.verdict(one.arxivId)).toBe("kept");
    expect(sieve.verdict(two.arxivId)).toBe("unjudged");
    expect(sieve.kept()).toEqual([one]);
  });

  it("lists the most recently kept first, once each", () => {
    const { sieve } = openTab();
    sieve.keep(one);
    sieve.keep(two);
    sieve.keep(one);
    expect(sieve.kept()).toEqual([two, one]);
  });

  it("forgets a removed paper", () => {
    const { sieve } = openTab();
    sieve.keep(one);
    sieve.remove(one.arxivId);
    expect(sieve.verdict(one.arxivId)).toBe("unjudged");
    expect(openTab().sieve.kept()).toEqual([]);
  });
});

describe("letting go", () => {
  it("is remembered and can be undone", () => {
    openTab().sieve.letGo(one.arxivId);
    const { sieve } = openTab();
    expect(sieve.verdict(one.arxivId)).toBe("let-go");
    sieve.undoLetGo(one.arxivId);
    expect(sieve.verdict(one.arxivId)).toBe("unjudged");
  });

  it("takes a kept paper out, and undo puts it back in its place", () => {
    const { sieve } = openTab();
    for (const each of [one, two, three]) sieve.keep(each);

    sieve.letGo(two.arxivId);
    expect(sieve.verdict(two.arxivId)).toBe("let-go");
    expect(sieve.kept()).toEqual([three, one]);

    sieve.undoLetGo(two.arxivId);
    expect(sieve.verdict(two.arxivId)).toBe("kept");
    expect(sieve.kept()).toEqual([three, two, one]);
    expect(openTab().sieve.kept()).toEqual([three, two, one]);
  });

  it("can be undone after a reload or from another tab", () => {
    const { sieve } = openTab();
    for (const each of [one, two, three]) sieve.keep(each);
    sieve.letGo(two.arxivId);

    const later = openTab().sieve;
    later.undoLetGo(two.arxivId);
    expect(later.kept()).toEqual([three, two, one]);
  });

  it("forgets the old place once the paper is kept or restored", () => {
    const { sieve } = openTab();
    sieve.keep(one);
    sieve.letGo(one.arxivId);
    sieve.undoLetGo(one.arxivId);
    sieve.remove(one.arxivId);
    sieve.letGo(one.arxivId);
    sieve.undoLetGo(one.arxivId);
    expect(sieve.verdict(one.arxivId)).toBe("unjudged");
  });

  it("reads data saved without old places", () => {
    localStorage.setItem(KEY, JSON.stringify({ version: 1, kept: [], letGo: [one.arxivId] }));
    const { sieve } = openTab();
    expect(sieve.verdict(one.arxivId)).toBe("let-go");
    sieve.undoLetGo(one.arxivId);
    expect(sieve.verdict(one.arxivId)).toBe("unjudged");
  });

  it("is replaced by keeping the paper", () => {
    const { sieve } = openTab();
    sieve.letGo(one.arxivId);
    sieve.keep(one);
    expect(sieve.verdict(one.arxivId)).toBe("kept");
    sieve.remove(one.arxivId);
    expect(sieve.verdict(one.arxivId)).toBe("unjudged");
  });
});

describe("several tabs", () => {
  it("never erases what another tab kept", () => {
    const [a, b] = [openTab().sieve, openTab().sieve];
    a.keep(one);
    b.keep(two);
    b.letGo(three.arxivId);
    a.remove(three.arxivId);

    const { sieve } = openTab();
    expect(sieve.kept()).toEqual([two, one]);
    expect(sieve.verdict(three.arxivId)).toBe("let-go");
  });

  it.each([KEY, null])("follows a change of the storage key %s", (key) => {
    const { events, sieve } = openTab();
    const listener = vi.fn();
    sieve.subscribe(listener);
    openTab().sieve.keep(one);

    events.dispatchEvent(new StorageEvent("storage", { key: "another-site" }));
    expect(listener).not.toHaveBeenCalled();

    events.dispatchEvent(new StorageEvent("storage", { key }));
    expect(listener).toHaveBeenCalledTimes(1);
    expect(sieve.kept()).toEqual([one]);
  });
});

describe("subscribe", () => {
  it("reports every change until unsubscribed", () => {
    const { sieve } = openTab();
    const listener = vi.fn();
    const unsubscribe = sieve.subscribe(listener);
    sieve.keep(one);
    sieve.letGo(one.arxivId);
    expect(listener).toHaveBeenCalledTimes(2);
    unsubscribe();
    sieve.undoLetGo(one.arxivId);
    expect(listener).toHaveBeenCalledTimes(2);
  });
});

describe("damaged storage", () => {
  it.each(["{not json", '{"version":99}', "null", '{"version":1,"kept":{}}'])(
    "sets %s aside and starts empty",
    (original) => {
      localStorage.setItem(KEY, original);
      const { sieve } = openTab();
      expect(sieve.kept()).toEqual([]);
      expect(localStorage.getItem(`${KEY}:unreadable-1000`)).toBe(original);
      expect(localStorage.getItem(KEY)).toBeNull();
    },
  );

  it("skips damaged entries and keeps the others", () => {
    const kept = [
      { paper: { ...one, arxivId: "nonsense" }, keptAt: 3 },
      { paper: two, keptAt: 2 },
      { paper: three },
      null,
    ];
    localStorage.setItem(
      KEY,
      JSON.stringify({ version: 1, kept, letGo: [5, "nonsense", "2001.00009"] }),
    );
    const { sieve } = openTab();
    expect(sieve.kept()).toEqual([two]);
    expect(sieve.verdict("2001.00009")).toBe("let-go");
  });
});

describe("when the browser refuses to save", () => {
  it("keeps working in memory and says so", () => {
    const { sieve } = openTab();
    expect(sieve.isSaving()).toBe(true);
    const listener = vi.fn();
    sieve.subscribe(listener);
    const blocked = blockWrites();

    sieve.keep(one);
    sieve.keep(two);
    expect(sieve.kept()).toEqual([two, one]);
    expect(sieve.isSaving()).toBe(false);
    expect(listener).toHaveBeenCalledTimes(2);

    blocked.mockRestore();
    sieve.keep(three);
    expect(sieve.isSaving()).toBe(true);
    expect(openTab().sieve.kept()).toEqual([three, two, one]);
  });

  it("works without any storage", () => {
    const { sieve } = openTab(null);
    sieve.keep(one);
    expect(sieve.kept()).toEqual([one]);
    expect(sieve.isSaving()).toBe(false);
  });
});
