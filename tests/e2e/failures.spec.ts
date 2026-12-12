import { expect, test, type Page } from "@playwright/test";
import { mockOpenAlex, QUERY, TITLE } from "./support.ts";

const paperTitles = (page: Page) => page.locator("#papers").getByRole("heading");
const tray = (page: Page) => page.getByRole("complementary", { name: "Kept papers" });
const message = (page: Page) => page.locator("#message");
const keyField = (page: Page) => message(page).getByLabel("OpenAlex key", { exact: true });
const spentBudget = { status: 429, json: { reason: "daily_budget" } };

async function searchFor(page: Page, text: string) {
  await page.getByLabel("Search arXiv papers").fill(text);
  await page.getByLabel("Search arXiv papers").press("Enter");
}

test("no results suggest what to change", async ({ page }) => {
  await mockOpenAlex(page, () => ({ json: { meta: { count: 0 }, results: [] } }));
  await page.goto("./");
  await searchFor(page, "qwertyuiop");
  const text = message(page).getByText(
    "No papers match this search. Try fewer words or another field.",
  );
  await expect(text).toBeVisible();
  await expect(text).toBeFocused();
  await expect(page.locator("#results")).toBeHidden();
  await expect(page.locator("#announcer")).toHaveText(/^No papers match/);
});

test.describe("when the daily limit is reached", () => {
  test.use({ timezoneId: "Europe/Rome" });

  test.beforeEach(async ({ page }) => {
    await page.clock.setFixedTime(new Date("2026-12-12T10:00:00Z"));
  });

  test("says when searches return and where to go meanwhile", async ({ page }) => {
    await mockOpenAlex(page, () => spentBudget);
    await page.goto("?q=prime+gaps");
    await expect(
      message(page).getByText("You've used today's free searches. They reset at 01:00."),
    ).toBeVisible();
    const link = message(page).getByRole("link", { name: "Search on arXiv instead" });
    await expect(link).toHaveAttribute(
      "href",
      "https://arxiv.org/search/?query=prime+gaps&searchtype=all",
    );
    await page.goto("?author=Terence+Tao");
    await expect(link).toHaveAttribute(
      "href",
      "https://arxiv.org/search/?query=Terence+Tao&searchtype=author",
    );
  });

  test("a personal key continues the search and stays out of addresses", async ({ page }) => {
    const calls = await mockOpenAlex(page, (_, headers) =>
      headers.authorization === "Bearer test-key" ? {} : spentBudget,
    );
    await page.goto("?q=prime+gaps");
    await expect(message(page)).toContainText("Stored in this browser and sent only to OpenAlex.");
    await keyField(page).fill("two words");
    await keyField(page).press("Enter");
    await expect(keyField(page)).toHaveAccessibleDescription(/Couldn't save this key/);

    await keyField(page).fill(" test-key ");
    await keyField(page).press("Enter");
    await expect(paperTitles(page)).toHaveCount(6);
    await expect(message(page)).toBeEmpty();
    expect(calls.map(String).join()).not.toContain("test-key");
    expect(page.url()).not.toContain("test-key");
  });
});

test("a busy OpenAlex is not blamed on the connection", async ({ page }) => {
  let busy = true;
  await mockOpenAlex(page, () =>
    busy ? { status: 429, json: {}, headers: { "Retry-After": "15" } } : {},
  );
  await page.goto("?q=graph");
  await expect(
    message(page).getByText("OpenAlex is busy right now. Try again in a moment."),
  ).toBeVisible();
  busy = false;
  await message(page).getByRole("button", { name: "Try again" }).click();
  await expect(paperTitles(page)).toHaveCount(6);
});

test("a refused key can be removed", async ({ page }) => {
  await mockOpenAlex(page, (_, headers) => (headers.authorization ? { status: 401 } : {}));
  await page.addInitScript(() => {
    if (!sessionStorage.getItem("seeded")) localStorage.setItem("papersieve:openalex-key", "old");
    sessionStorage.setItem("seeded", "yes");
  });
  await page.goto("?q=prime+gaps");
  await expect(
    message(page).getByText("OpenAlex didn't accept your key. Check it or remove it."),
  ).toBeVisible();
  await message(page).getByRole("button", { name: "Remove key" }).click();
  await expect(paperTitles(page)).toHaveCount(6);

  await page.reload();
  await expect(paperTitles(page)).toHaveCount(6);
});

test("a saved key can be removed at any time", async ({ page }) => {
  await mockOpenAlex(page);
  await page.goto("./");
  const settings = page.getByRole("contentinfo");
  await settings.locator("summary").click();
  await settings.getByRole("textbox", { name: "OpenAlex key" }).fill("test-key");
  await settings.getByRole("button", { name: "Save key" }).click();
  await expect(settings.getByRole("button", { name: "Remove key" })).toBeFocused();
  expect(await page.evaluate(() => localStorage.getItem("papersieve:openalex-key"))).toBe(
    "test-key",
  );
  await settings.getByRole("button", { name: "Remove key" }).click();
  await expect(settings.getByRole("textbox", { name: "OpenAlex key" })).toBeFocused();
  expect(await page.evaluate(() => localStorage.getItem("papersieve:openalex-key"))).toBeNull();
});

test("a lost connection can be retried", async ({ page }) => {
  let online = false;
  await mockOpenAlex(page, () => (online ? {} : "offline"));
  await page.goto("./");
  await searchFor(page, "graph");
  const text = message(page).getByText(
    "Couldn't reach OpenAlex. Check your connection and try again.",
  );
  await expect(text).toBeFocused();

  const retry = page.getByRole("button", { name: "Try again" });
  await retry.click();
  await expect(text).toBeFocused();

  online = true;
  await retry.click();
  await expect(paperTitles(page)).toHaveCount(6);
  await expect(page.locator("#result-count")).toBeFocused();
  await expect(message(page)).toBeEmpty();
});

for (const [name, reply] of [
  ["daily limit", spentBudget],
  ["refused key", { status: 401 }],
  ["server error", { status: 500 }],
  ["lost connection", "offline"],
] as const) {
  test(`kept papers stay usable after a ${name}`, async ({ page }) => {
    await mockOpenAlex(page, (url) => (url.searchParams.get("search") === "graph" ? reply : {}));
    await page.goto(`?q=${QUERY}`);
    await page.getByRole("button", { name: `Keep: ${TITLE}`, exact: true }).click();
    await searchFor(page, "graph");

    await expect(message(page)).not.toBeEmpty();
    await expect(paperTitles(page)).toHaveCount(0);
    await expect(tray(page).getByRole("link", { name: TITLE })).toBeVisible();
    const download = page.waitForEvent("download");
    await tray(page).getByRole("button", { name: "Export .bib" }).click();
    await download;
  });
}

test("a browser that cannot save says so and offers the export", async ({ page }) => {
  await mockOpenAlex(page);
  await page.addInitScript(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException("blocked", "QuotaExceededError");
    };
  });
  await page.setViewportSize({ width: 375, height: 667 });
  await page.goto(`?q=${QUERY}`);
  const warning = page.getByText(
    "This browser isn't saving your kept papers. Export them before you leave.",
  );
  await expect(paperTitles(page)).toHaveCount(6);
  await expect(warning).toHaveCount(0);

  await page.getByRole("button", { name: `Keep: ${TITLE}`, exact: true }).click();
  await expect(warning).toBeInViewport();
  await expect(page.getByRole("link", { name: "Kept 1" })).toHaveCount(1);
  const download = page.waitForEvent("download");
  await page.locator("#strip").getByRole("button", { name: "Export .bib" }).click();
  await download;
});

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("the page points to arXiv's own search", async ({ page }) => {
    await page.goto("./");
    await expect(page.getByText(/PaperSieve needs JavaScript to search/)).toBeVisible();
    await expect(page.getByRole("link", { name: "arXiv's own search" })).toHaveAttribute(
      "href",
      "https://arxiv.org/search/",
    );
  });
});
