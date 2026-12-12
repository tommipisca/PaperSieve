import { isRecord } from "../guards.ts";
import { isPaper } from "../paper.ts";
import type { Search } from "../search/search.ts";
import { parseResponse, type SearchResult } from "./parse.ts";
import { buildRequestUrl } from "./request.ts";

export type FailureKind = "daily-limit" | "bad-key" | "busy" | "unavailable";

export class OpenAlexError extends Error {
  override readonly name = "OpenAlexError";
  readonly kind: FailureKind;

  constructor(kind: FailureKind, options?: ErrorOptions) {
    super(`OpenAlex search failed: ${kind}`, options);
    this.kind = kind;
  }
}

export interface ClientOptions {
  fetch?: typeof fetch;
  /** Holds earlier results, so going back or reloading costs no search. */
  cache?: Storage | null;
  apiKey?: () => string | null;
  today?: () => Date;
}

export interface Client {
  /** Rejects with an OpenAlexError, or with the signal's reason when cancelled. */
  search(search: Search, signal: AbortSignal): Promise<SearchResult>;
}

const TIMEOUT_MS = 15_000;
const MAX_RETRY_WAIT_MS = 5_000;
const CACHE_PREFIX = "papersieve:response:";

export function createClient({
  fetch: send = fetch,
  cache = null,
  apiKey = () => null,
  today = () => new Date(),
}: ClientOptions = {}): Client {
  async function request(url: URL, signal: AbortSignal): Promise<SearchResult> {
    const key = apiKey();
    const init: RequestInit = { signal };
    if (key) init.headers = { Authorization: `Bearer ${key}` };

    let response = await send(url, init);
    if (response.status === 429 && !(await isDailyLimit(response))) {
      const delay = retryDelay(response);
      if (delay > MAX_RETRY_WAIT_MS) throw new OpenAlexError("busy");
      await wait(delay, signal);
      response = await send(url, init);
    }
    // OpenAlex answers 403 until a new key is activated by email.
    if (response.status === 401 || (response.status === 403 && key)) {
      throw new OpenAlexError("bad-key");
    }
    if (response.status === 429) {
      throw new OpenAlexError((await isDailyLimit(response)) ? "daily-limit" : "busy");
    }
    if (!response.ok) throw new OpenAlexError("unavailable");
    return parseResponse(await response.json());
  }

  return {
    async search(search, signal) {
      const url = buildRequestUrl(search, today());
      const cached = readCache(cache, url);
      if (cached) return cached;

      const timeout = new AbortController();
      const timer = setTimeout(() => {
        timeout.abort();
      }, TIMEOUT_MS);
      try {
        const result = await request(url, AbortSignal.any([signal, timeout.signal]));
        writeCache(cache, url, result);
        return result;
      } catch (error) {
        signal.throwIfAborted();
        if (error instanceof OpenAlexError) throw error;
        throw new OpenAlexError("unavailable", { cause: error });
      } finally {
        clearTimeout(timer);
      }
    },
  };
}

/** OpenAlex also answers 429 to anonymous searches while it is under heavy load. */
async function isDailyLimit(response: Response): Promise<boolean> {
  if (response.headers.get("X-RateLimit-Remaining") === "0") return true;
  const body: unknown = await response
    .clone()
    .json()
    .catch(() => null);
  return isRecord(body) && body.reason === "daily_budget";
}

function retryDelay(response: Response): number {
  const seconds = Number(response.headers.get("Retry-After") ?? 1);
  return Number.isFinite(seconds) ? seconds * 1000 : 1000;
}

function wait(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(resolve, ms);
    signal.addEventListener(
      "abort",
      () => {
        clearTimeout(timer);
        reject(signal.reason as Error);
      },
      { once: true },
    );
  });
}

function readCache(cache: Storage | null, url: URL): SearchResult | null {
  try {
    const value: unknown = JSON.parse(cache?.getItem(CACHE_PREFIX + url.search) ?? "null");
    return isSearchResult(value) ? value : null;
  } catch {
    return null;
  }
}

/** Keeps the parsed result: a raw response takes about 300 kB of a 5 MB quota. */
function writeCache(cache: Storage | null, url: URL, result: SearchResult): void {
  if (!cache) return;
  const key = CACHE_PREFIX + url.search;
  const value = JSON.stringify(result);
  try {
    cache.setItem(key, value);
  } catch {
    try {
      clearResponses(cache);
      cache.setItem(key, value);
    } catch {
      // Without a cache the search still works; it only costs more requests.
    }
  }
}

function clearResponses(cache: Storage): void {
  const keys = Array.from({ length: cache.length }, (_, index) => cache.key(index));
  for (const key of keys) {
    if (key?.startsWith(CACHE_PREFIX)) cache.removeItem(key);
  }
}

function isSearchResult(value: unknown): value is SearchResult {
  return (
    isRecord(value) &&
    typeof value.total === "number" &&
    Array.isArray(value.papers) &&
    value.papers.every(isPaper)
  );
}
