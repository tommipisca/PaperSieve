import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import attention from "../../tests/fixtures/attention.json";
import type { Search } from "../search/search.ts";
import { createClient, OpenAlexError, type ClientOptions } from "./client.ts";

const search: Search = {
  query: "attention is all you need",
  author: "",
  field: null,
  sort: "relevance",
  page: 1,
};

type Reply = () => Response | Promise<Response>;

const ok: Reply = () => Response.json(attention);
const status =
  (code: number, body: unknown = {}, headers: Record<string, string> = {}): Reply =>
  () =>
    Response.json(body, { status: code, headers });

/** Answers each call with the next reply, and the last one from then on. */
function setup(replies: [Reply, ...Reply[]], options: ClientOptions = {}) {
  const requests: Request[] = [];
  const fakeFetch: typeof fetch = async (input, init) => {
    const request = new Request(input, init);
    const reply = replies[Math.min(requests.length, replies.length - 1)] ?? replies[0];
    requests.push(request);
    return reply();
  };
  const client = createClient({ fetch: fakeFetch, cache: sessionStorage, ...options });
  const run = (part: Partial<Search> = {}, signal = new AbortController().signal) =>
    client.search({ ...search, ...part }, signal);
  return { requests, run };
}

beforeEach(() => {
  sessionStorage.clear();
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("cache", () => {
  it("answers a repeated search without a second request", async () => {
    const { requests, run } = setup([ok]);
    const first = await run();
    expect(await run()).toEqual(first);
    expect(first.papers[0]?.arxivId).toBe("1706.03762");
    expect(requests).toHaveLength(1);

    await run({ page: 2 });
    expect(requests).toHaveLength(2);
  });

  it("does not remember failures", async () => {
    const { run } = setup([status(500), ok]);
    await expect(run()).rejects.toBeInstanceOf(OpenAlexError);
    expect((await run()).papers).toHaveLength(6);
  });

  it("fetches again when an entry is unreadable", async () => {
    const { requests, run } = setup([ok]);
    await run();
    const key = sessionStorage.key(0) ?? "";
    for (const damaged of ["{not json", "null", '{"total":1}']) {
      sessionStorage.setItem(key, damaged);
      expect((await run()).papers).toHaveLength(6);
    }
    expect(requests).toHaveLength(4);
  });

  it("makes room by dropping older responses, and leaves other data alone", async () => {
    sessionStorage.setItem("papersieve:response:old", "x");
    sessionStorage.setItem("other-site:data", "x");
    const { requests, run } = setup([ok]);
    const setItem = vi.spyOn(Storage.prototype, "setItem").mockImplementationOnce(() => {
      throw new DOMException("full", "QuotaExceededError");
    });

    await run();
    await run();

    expect(setItem).toHaveBeenCalledTimes(2);
    expect(requests).toHaveLength(1);
    expect(sessionStorage.getItem("papersieve:response:old")).toBeNull();
    expect(sessionStorage.getItem("other-site:data")).toBe("x");
  });

  it("still answers when nothing can be stored", async () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("blocked", "SecurityError");
    });
    expect((await setup([ok]).run()).papers).toHaveLength(6);
    expect((await setup([ok], { cache: null }).run()).papers).toHaveLength(6);
  });
});

describe("personal key", () => {
  it("travels in a header and nowhere else", async () => {
    const { requests, run } = setup([ok], { apiKey: () => "secret-key" });
    await run();
    expect(requests[0]?.headers.get("Authorization")).toBe("Bearer secret-key");
    expect(requests[0]?.url).not.toContain("secret-key");
    const stored = JSON.stringify(sessionStorage);
    expect(stored).toContain("1706.03762");
    expect(stored).not.toContain("secret-key");
  });

  it("adds no header without a key, which would cost a preflight request", async () => {
    const { requests, run } = setup([ok], { apiKey: () => null });
    await run();
    expect([...(requests[0]?.headers.keys() ?? [])]).toEqual([]);
  });
});

describe("failures", () => {
  it.each([
    ["a refused key", status(401), "bad-key"],
    ["a spent budget", status(429, { reason: "daily_budget" }), "daily-limit"],
    ["nothing left", status(429, {}, { "X-RateLimit-Remaining": "0" }), "daily-limit"],
    ["a server error", status(500), "unavailable"],
    ["a rejected query", status(400), "unavailable"],
    ["an unexpected body", status(200, {}), "unavailable"],
    ["invalid JSON", () => new Response("<html>"), "unavailable"],
    ["no connection", () => Promise.reject(new TypeError("Failed to fetch")), "unavailable"],
  ] as const)("names %s", async (_, reply, kind) => {
    await expect(setup([reply]).run()).rejects.toMatchObject({ name: "OpenAlexError", kind });
  });

  it("treats a key that is not active yet as refused", async () => {
    const { run } = setup([status(403)], { apiKey: () => "test-key" });
    await expect(run()).rejects.toMatchObject({ kind: "bad-key" });
  });

  it("says that OpenAlex is busy at once when the wait it asks for is long", async () => {
    const { requests, run } = setup([status(429, {}, { "Retry-After": "15" }), ok]);
    await expect(run()).rejects.toMatchObject({ kind: "busy" });
    expect(requests).toHaveLength(1);
  });

  it("waits and tries once more when asked to slow down", async () => {
    vi.useFakeTimers();
    const { requests, run } = setup([status(429, {}, { "Retry-After": "2" }), ok]);
    const result = run();
    await vi.advanceTimersByTimeAsync(1900);
    expect(requests).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(200);
    expect((await result).papers).toHaveLength(6);
  });

  it("gives up after one retry", async () => {
    vi.useFakeTimers();
    const { requests, run } = setup([status(429, {}, { "Retry-After": "5" })]);
    const result = expect(run()).rejects.toMatchObject({ kind: "busy" });
    await vi.advanceTimersByTimeAsync(5000);
    await result;
    expect(requests).toHaveLength(2);
  });

  it("stops waiting for an answer after fifteen seconds", async () => {
    vi.useFakeTimers();
    const hang: typeof fetch = (_, init) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => {
          reject(init.signal?.reason as Error);
        });
      });
    const client = createClient({ fetch: hang, cache: null });
    const result = expect(
      client.search(search, new AbortController().signal),
    ).rejects.toMatchObject({ kind: "unavailable" });
    await vi.advanceTimersByTimeAsync(15_000);
    await result;
  });

  it("passes on a cancelled search as an AbortError", async () => {
    const controller = new AbortController();
    const { run } = setup([
      () => {
        controller.abort();
        return Promise.reject(controller.signal.reason as Error);
      },
    ]);
    await expect(run({}, controller.signal)).rejects.toMatchObject({ name: "AbortError" });
  });

  it("can be cancelled while waiting to retry", async () => {
    const controller = new AbortController();
    const { requests, run } = setup([status(429, {}, { "Retry-After": "2" }), ok]);
    const result = expect(run({}, controller.signal)).rejects.toMatchObject({ name: "AbortError" });
    setTimeout(() => {
      controller.abort();
    }, 20);
    await result;
    expect(requests).toHaveLength(1);
  });
});
