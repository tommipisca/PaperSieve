import { expect, test, type Page } from "@playwright/test";
import { attention, mockOpenAlex, pageTwo, QUERY, respondWith, TITLE } from "./support.ts";

const count = (page: Page) => page.locator("#result-count");
const paperTitles = (page: Page) => page.getByRole("heading", { level: 3 });
const searchField = (page: Page) => page.getByLabel("Search arXiv papers");

async function searchFor(page: Page, text: string) {
  await searchField(page).fill(text);
  await searchField(page).press("Enter");
}

test("searching from home shows the papers and moves focus to their count", async ({ page }) => {
  const calls = await mockOpenAlex(page);
  await page.goto("./");
  await searchFor(page, QUERY);

  await expect(count(page)).toHaveText("231,021 papers");
  await expect(count(page)).toBeFocused();
  await expect(page.locator("#announcer")).toHaveText("231,021 papers");
  await expect(paperTitles(page)).toHaveCount(6);
  await expect(page).toHaveURL(/\?q=attention\+is\+all\+you\+need$/);
  await expect(page).toHaveTitle(`${QUERY} - PaperSieve`);
  expect(calls).toHaveLength(1);
});

test("a paper shows what is needed to judge it", async ({ page }) => {
  await mockOpenAlex(page);
  await page.goto(`?q=${QUERY}`);
  const paper = page.getByRole("listitem").filter({ hasText: "Ashish Vaswani" });

  await expect(paper.getByRole("link", { name: TITLE, exact: true })).toHaveAttribute(
    "href",
    "https://arxiv.org/abs/1706.03762",
  );
  await expect(paper).toContainText("Ashish Vaswani, Noam Shazeer, Niki Parmar and 5 others");
  await expect(paper).toContainText(/Posted June 2017, cited [\d,]+ times/);
  await expect(paper.getByRole("heading").locator("mark")).toHaveText(["Attention", "Need"]);
  await expect(paper.locator(".abstract mark").first()).toHaveText("attention");
  await expect(paper.getByRole("link", { name: `PDF: ${TITLE}` })).toHaveAttribute(
    "href",
    "https://arxiv.org/pdf/1706.03762",
  );
});

test("an abstract opens in place", async ({ page }) => {
  await mockOpenAlex(page);
  await page.goto(`?q=${QUERY}`);
  const button = page.getByRole("button", { name: `Read full abstract: ${TITLE}`, exact: true });
  const abstract = page.locator(".abstract-text").first();

  await expect(button).toHaveAttribute("aria-expanded", "false");
  const folded = (await abstract.boundingBox())?.height ?? 0;
  await button.click();
  await expect(button).toHaveAttribute("aria-expanded", "true");
  expect((await abstract.boundingBox())?.height).toBeGreaterThan(folded * 1.5);
  await button.click();
  await expect(button).toHaveAttribute("aria-expanded", "false");
  expect((await abstract.boundingBox())?.height).toBeCloseTo(folded, 1);
});

test("short, missing and retracted papers are handled", async ({ page }) => {
  const locations = (id: string) => [{ landing_page_url: `https://arxiv.org/abs/${id}` }];
  await mockOpenAlex(page, () => ({
    json: respondWith([
      {
        title: "Short",
        locations: locations("2001.00001"),
        abstract_inverted_index: { Brief: [0] },
      },
      { title: "Missing", locations: locations("2001.00002"), abstract_inverted_index: null },
      { title: "Gone", locations: locations("2001.00003"), is_retracted: true },
    ]),
  }));
  await page.goto("?q=x");
  const paper = (title: string) =>
    page.getByRole("listitem").filter({ has: page.getByRole("heading", { name: title }) });

  await expect(paper("Short")).toContainText("Brief");
  await expect(paper("Short").getByRole("button", { name: /Read full abstract/ })).toHaveCount(0);

  await expect(paper("Missing")).toContainText("No abstract available here. Read it on arXiv.");
  await expect(paper("Missing").getByRole("link", { name: "Read it on arXiv" })).toHaveAttribute(
    "href",
    "https://arxiv.org/abs/2001.00002",
  );
  await expect(paper("Gone").getByText("Retracted", { exact: true })).toBeVisible();
  await expect(paper("Short").getByText("Retracted")).toHaveCount(0);
});

test("text from OpenAlex is never treated as markup", async ({ page }) => {
  await mockOpenAlex(page, () => ({
    json: respondWith([{ title: '<img src=x onerror="document.title=1">' }]),
  }));
  await page.goto("?q=x");
  await expect(paperTitles(page)).toHaveText(['<img src=x onerror="document.title=1">']);
  await expect(page.locator("#papers img")).toHaveCount(0);
});

test("an address restores the whole search without taking focus", async ({ page }) => {
  const calls = await mockOpenAlex(page);
  await page.goto("?q=graph&author=vaswani&field=17&sort=cited&page=2");

  await expect(paperTitles(page)).toHaveCount(6);
  await expect(searchField(page)).toHaveValue("graph");
  await expect(page.getByLabel("Author")).toHaveValue("vaswani");
  await expect(page.getByLabel("Field")).toHaveValue("17");
  await expect(page.getByLabel("Sort")).toHaveValue("cited");
  await expect(count(page)).not.toBeFocused();
  expect(calls).toHaveLength(1);
  expect(calls[0]?.searchParams.get("page")).toBe("2");
});

test("changing a filter searches again from the first page", async ({ page }) => {
  const calls = await mockOpenAlex(page);
  await page.goto("./");
  await page.getByLabel("Field").selectOption("Mathematics");
  await searchFor(page, "graph");
  await expect(count(page)).toBeFocused();
  expect(calls).toHaveLength(1);
  expect(calls[0]?.searchParams.get("filter")).toContain("primary_topic.field.id:26");

  await page.goto("?q=graph&page=2");
  await expect(count(page)).toBeVisible();
  await page.getByLabel("Sort").focus();
  await page.getByLabel("Sort").selectOption("Most cited");
  await expect(page).toHaveURL(/\?q=graph&sort=cited$/);
  await expect.poll(() => calls.at(-1)?.searchParams.get("sort")).toBe("cited_by_count:desc");
  await expect(page.getByLabel("Sort")).toBeFocused();
});

test("newest explains what it leaves out", async ({ page }) => {
  await mockOpenAlex(page);
  const note = page.getByText("Newest shows preprints without a journal version.");
  await page.goto("?q=graph&sort=newest");
  await expect(note).toBeVisible();
  await page.getByLabel("Sort").selectOption("Relevance");
  await expect(note).toBeHidden();
});

test("pages are links that stop at the last page", async ({ page }) => {
  await mockOpenAlex(page, (url) =>
    url.searchParams.get("page") === "2"
      ? { json: { ...pageTwo, meta: { count: 30 } } }
      : { json: { ...attention, meta: { count: 30 } } },
  );
  await page.goto("?q=attention");
  const pages = page.getByRole("navigation", { name: "Result pages" });
  await expect(pages).toContainText("Page 1 of 2");
  await expect(pages.getByRole("link", { name: "Previous" })).toHaveCount(0);

  await pages.getByRole("link", { name: "Next" }).click();
  await expect(pages).toContainText("Page 2 of 2");
  await expect(page).toHaveURL(/\?q=attention&page=2$/);
  await expect(count(page)).toBeFocused();
  await expect(paperTitles(page).first()).toHaveText(
    "Attention Is All You Need for Chinese Word Segmentation",
  );
  await expect(pages.getByRole("link", { name: "Next" })).toHaveCount(0);
  await expect(pages.getByRole("link", { name: "Previous" })).toHaveAttribute(
    "href",
    "?q=attention",
  );
});

test("there is no next page after the last one OpenAlex serves", async ({ page }) => {
  await mockOpenAlex(page);
  await page.goto("?q=attention&page=400");
  const pages = page.getByRole("navigation", { name: "Result pages" });
  await expect(pages).toContainText("Page 400 of 400");
  await expect(pages.getByRole("link", { name: "Next" })).toHaveCount(0);
});

test("Back returns to the previous search and then home, at no cost", async ({ page }) => {
  const calls = await mockOpenAlex(page, (url) =>
    url.searchParams.get("search") === "second" ? { json: pageTwo } : {},
  );
  await page.goto("./");
  await searchFor(page, "first");
  await expect(paperTitles(page).first()).toHaveText(TITLE);
  await searchFor(page, "second");
  await expect(paperTitles(page).first()).toHaveText(/Chinese Word Segmentation/);

  await page.goBack();
  await expect(paperTitles(page).first()).toHaveText(TITLE);
  await expect(searchField(page)).toHaveValue("first");
  expect(calls).toHaveLength(2);

  await page.goBack();
  await expect(page.getByRole("heading", { level: 1 })).toBeInViewport();
  await expect(count(page)).toBeHidden();
  await expect(searchField(page)).toHaveValue("");
  await expect(page).toHaveTitle("PaperSieve");
});

test("an author alone is ordered by citations", async ({ page }) => {
  const calls = await mockOpenAlex(page);
  await page.goto("?author=vaswani");
  await expect(paperTitles(page)).toHaveCount(6);
  const sort = page.getByLabel("Sort");
  await expect(sort).toHaveValue("cited");
  await expect(sort.getByRole("option", { name: "Relevance" })).toBeDisabled();

  await searchFor(page, "attention");
  await expect(page).toHaveURL(/\?q=attention&author=vaswani$/);
  await expect(sort).toHaveValue("relevance");
  await expect.poll(() => calls.length).toBe(2);
});

test("a search needs a keyword or an author", async ({ page }) => {
  const calls = await mockOpenAlex(page);
  await page.goto("./");
  await searchFor(page, "  ");
  const error = page.getByText("Enter a keyword or an author.");
  await expect(error).toBeVisible();
  await expect(searchField(page)).toBeFocused();
  await expect(searchField(page)).toHaveAttribute("aria-invalid", "true");
  await expect(searchField(page)).toHaveAccessibleDescription("Enter a keyword or an author.");
  expect(calls).toHaveLength(0);

  await searchField(page).fill("g");
  await expect(error).toBeHidden();
  await expect(searchField(page)).not.toHaveAttribute("aria-invalid");
});

test("a slow search never replaces a later one", async ({ page }) => {
  await mockOpenAlex(page, (url) =>
    url.searchParams.get("search") === "slow" ? { delayMs: 800 } : { json: pageTwo },
  );
  await page.goto("./");
  await searchFor(page, "slow");
  await searchFor(page, "fast");
  await expect(paperTitles(page).first()).toHaveText(/Chinese Word Segmentation/);
  await page.waitForTimeout(1200);
  await expect(paperTitles(page).first()).toHaveText(/Chinese Word Segmentation/);
  await expect(page).toHaveURL(/\?q=fast$/);
});

test("a slow search says that it is running", async ({ page }) => {
  await mockOpenAlex(page, () => ({ delayMs: 1500 }));
  await page.goto("./");
  await searchFor(page, "graph");
  await expect(page.locator("#strip")).toContainText("Searching…");
  await expect(paperTitles(page)).toHaveCount(6);
  await expect(page.locator("#strip")).not.toContainText("Searching…");
});
