import type { Page } from "@playwright/test";
import attention from "../fixtures/attention.json" with { type: "json" };
import pageTwo from "../fixtures/page-two.json" with { type: "json" };

export { attention, pageTwo };

export const QUERY = "attention is all you need";
export const TITLE = "Attention Is All You Need";

type Work = (typeof attention.results)[number];

interface Reply {
  status?: number;
  json?: unknown;
  headers?: Record<string, string>;
  delayMs?: number;
}

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "Authorization",
  "Access-Control-Expose-Headers": "Retry-After, X-RateLimit-Remaining",
};

/** A response holding copies of the first recorded paper, changed as given. */
export function respondWith(works: Partial<Record<keyof Work, unknown>>[], count = works.length) {
  return { meta: { count }, results: works.map((work) => ({ ...attention.results[0], ...work })) };
}

/**
 * Answers for OpenAlex and returns the addresses requested so far. No test may
 * reach another site, so any other request fails the test.
 */
export async function mockOpenAlex(
  page: Page,
  reply: (url: URL, headers: Record<string, string>) => Reply | "offline" = () => ({}),
): Promise<URL[]> {
  const calls: URL[] = [];
  await page.context().route(
    (url) => url.hostname !== "localhost" && url.protocol.startsWith("http"),
    async (route) => {
      const request = route.request();
      const url = new URL(request.url());
      if (url.hostname !== "api.openalex.org") {
        await route.abort();
        throw new Error(`Unexpected request to ${url.href}`);
      }
      if (request.method() === "OPTIONS") {
        await route.fulfill({ status: 204, headers: CORS });
        return;
      }
      calls.push(url);
      const answer = reply(url, request.headers());
      if (answer === "offline") {
        await route.abort("internetdisconnected");
        return;
      }
      const { status = 200, json = attention, headers = {}, delayMs = 0 } = answer;
      await new Promise((resolve) => setTimeout(resolve, delayMs));
      // A search cancelled in the meantime has nobody left to answer.
      await route
        .fulfill({ status, json, headers: { ...CORS, ...headers } })
        .catch(() => undefined);
    },
  );
  return calls;
}
