import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import { mockOpenAlex } from "./support.ts";

const titles = ["Newest paper", "Middle paper", "Oldest paper"];

/** Fills the storage once, so that a reload shows what the page saved. */
async function openWith(page: Page, papers: string[]) {
  const calls = await mockOpenAlex(page);
  await page.goto("kept.html");
  await page.evaluate((papers) => {
    const kept = papers.map((title, index) => ({
      keptAt: 100 - index,
      paper: {
        arxivId: `2001.0000${index + 1}`,
        title,
        authors: ["Ada Lovelace"],
        abstract: "A short abstract",
        posted: { year: 2020, month: 1 },
        citations: 2,
        retracted: false,
      },
    }));
    localStorage.setItem("papersieve:sieve", JSON.stringify({ version: 1, kept, letGo: [] }));
  }, papers);
  await page.reload();
  return calls;
}

const heading = (page: Page) => page.getByRole("heading", { level: 1 });
const paperTitles = (page: Page) => page.getByRole("listitem").getByRole("heading");
const remove = (page: Page, title: string) =>
  page.getByRole("button", { name: `Remove: ${title}`, exact: true });
const exportButton = (page: Page) => page.getByRole("button", { name: "Export .bib" });

test("shows every kept paper without asking OpenAlex", async ({ page }) => {
  const calls = await openWith(page, titles);
  await expect(paperTitles(page)).toHaveText(titles);
  const first = page.getByRole("listitem").first();
  await expect(first).toContainText("A short abstract");
  await expect(first.getByRole("link", { name: "PDF: Newest paper" })).toHaveAttribute(
    "href",
    "https://arxiv.org/pdf/2001.00001",
  );
  await expect(
    page.getByText(
      "Saved in this browser only, which may clear it over time. Export to keep a copy.",
    ),
  ).toBeVisible();
  const link = page.getByRole("banner").getByRole("link", { name: "Kept 3" });
  await expect(link).toHaveAttribute("aria-current", "page");
  expect(calls).toEqual([]);
});

test("removing papers moves focus to the nearest one left", async ({ page }) => {
  await openWith(page, titles);
  await remove(page, "Middle paper").click();
  await expect(paperTitles(page)).toHaveText(["Newest paper", "Oldest paper"]);
  await expect(remove(page, "Oldest paper")).toBeFocused();
  await expect(page.locator("#announcer")).toHaveText("Removed: Middle paper");

  await page.keyboard.press("Enter");
  await expect(remove(page, "Newest paper")).toBeFocused();

  await page.keyboard.press("Enter");
  await expect(heading(page)).toBeFocused();
  await expect(paperTitles(page)).toHaveCount(0);
  await page.reload();
  await expect(paperTitles(page)).toHaveCount(0);
});

test("exports every kept paper", async ({ page }) => {
  await openWith(page, titles);
  const [download] = await Promise.all([page.waitForEvent("download"), exportButton(page).click()]);
  expect(download.suggestedFilename()).toBe("papersieve.bib");
  const bibtex = await readFile(await download.path(), "utf8");
  expect([...bibtex.matchAll(/title = \{(.*)\}/g)].map((match) => match[1])).toEqual(titles);
});

test("invites to search when nothing is kept", async ({ page }) => {
  await openWith(page, []);
  await expect(
    page.getByText("No kept papers yet. Search arXiv and press Keep on the ones worth reading."),
  ).toBeVisible();
  await expect(exportButton(page)).toHaveCount(0);
  await page.getByRole("link", { name: "Search arXiv", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Search arXiv papers" })).toBeVisible();
});

test("follows changes made in another tab", async ({ page, context }) => {
  await openWith(page, titles);
  const other = await context.newPage();
  await other.goto("kept.html");
  await remove(other, "Newest paper").click();
  await expect(paperTitles(page)).toHaveText(["Middle paper", "Oldest paper"]);
});
