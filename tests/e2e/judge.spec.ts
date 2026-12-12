import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import { mockOpenAlex, pageTwo, QUERY, TITLE } from "./support.ts";

const button = (page: Page, action: string, title = TITLE) =>
  page.getByRole("button", { name: `${action}: ${title}`, exact: true });
const tray = (page: Page) => page.getByRole("complementary", { name: "Kept papers" });
const strip = (page: Page) => page.locator("#strip");
const firstHole = (page: Page) => page.locator(".hole").first();
const keptLink = (page: Page) => page.getByRole("banner").getByRole("link", { name: /^Kept/ });
const announcer = (page: Page) => page.locator("#announcer");

test("keeping a paper fills its hole and the tray, and can be taken back", async ({ page }) => {
  const calls = await mockOpenAlex(page);
  await page.goto(`?q=${QUERY}`);
  const keep = button(page, "Keep");
  await expect(keep).toHaveAttribute("aria-pressed", "false");
  await expect(strip(page)).toContainText("6 to judge, 0 kept, 0 let go");
  const white = await firstHole(page).evaluate((hole) => getComputedStyle(hole).backgroundColor);

  await keep.click();
  await expect(keep).toHaveAttribute("aria-pressed", "true");
  await expect(keptLink(page)).toHaveText("Kept 1");
  await expect(tray(page).getByRole("link", { name: TITLE })).toBeVisible();
  await expect(strip(page)).toContainText("5 to judge, 1 kept, 0 let go");
  await expect(firstHole(page)).toHaveCSS("background-color", "rgb(242, 183, 5)");
  await expect(announcer(page)).toHaveText(`Kept: ${TITLE}`);

  await keep.click();
  await expect(keep).toHaveAttribute("aria-pressed", "false");
  await expect(keptLink(page)).toHaveText("Kept 0");
  await expect(tray(page)).toContainText("Papers you keep appear here.");
  await expect(firstHole(page)).toHaveCSS("background-color", white);
  await expect(announcer(page)).toHaveText(`Removed: ${TITLE}`);
  expect(calls).toHaveLength(1);
});

test("letting go folds the paper away, and Undo brings it back", async ({ page }) => {
  await mockOpenAlex(page);
  await page.goto(`?q=${QUERY}`);
  const folded = page
    .getByRole("listitem")
    .filter({ hasText: `Let go: ${TITLE}` })
    .first();

  await button(page, "Let go").click();
  await expect(folded).toBeVisible();
  await expect(page.getByRole("heading", { name: TITLE, exact: true })).toHaveCount(0);
  await expect(button(page, "Undo")).toBeFocused();
  await expect(strip(page)).toContainText("5 to judge, 0 kept, 1 let go");
  await expect(announcer(page)).toHaveText(`Let go: ${TITLE}`);

  await button(page, "Undo").click();
  await expect(page.getByRole("heading", { name: TITLE, exact: true })).toBeVisible();
  await expect(button(page, "Let go")).toBeFocused();
  await expect(strip(page)).toContainText("6 to judge, 0 kept, 0 let go");
  await expect(announcer(page)).toHaveText(`Restored: ${TITLE}`);
});

test("letting go of a kept paper empties the tray until Undo", async ({ page }) => {
  await mockOpenAlex(page);
  await page.goto(`?q=${QUERY}`);
  await button(page, "Keep").click();
  await button(page, "Let go").click();
  await expect(tray(page)).toContainText("Papers you keep appear here.");
  await button(page, "Undo").click();
  await expect(tray(page).getByRole("link", { name: TITLE })).toBeVisible();
  await expect(button(page, "Keep")).toHaveAttribute("aria-pressed", "true");
});

test("Undo restores a kept paper after a reload too", async ({ page }) => {
  await mockOpenAlex(page);
  await page.goto(`?q=${QUERY}`);
  await button(page, "Keep").click();
  await button(page, "Let go").click();
  await page.reload();
  await button(page, "Undo").click();
  await expect(button(page, "Keep")).toHaveAttribute("aria-pressed", "true");
  await expect(keptLink(page)).toHaveText("Kept 1");
});

test("decisions last across reloads and searches", async ({ page }) => {
  await mockOpenAlex(page);
  const second = "Attention Is All You Need In Speech Separation";
  await page.goto(`?q=${QUERY}`);
  await button(page, "Keep").click();
  await button(page, "Let go", second).click();
  await expect(button(page, "Undo", second)).toBeVisible();

  for (const address of [`?q=${QUERY}`, "?q=another+search"]) {
    await page.goto(address);
    await expect(button(page, "Keep")).toHaveAttribute("aria-pressed", "true");
    await expect(button(page, "Undo", second)).toBeVisible();
    await expect(strip(page)).toContainText("4 to judge, 1 kept, 1 let go");
  }
});

test("a decision leaves the other papers as they were", async ({ page }) => {
  await mockOpenAlex(page);
  await page.goto(`?q=${QUERY}`);
  const abstract = page.getByRole("button", { name: `Read full abstract: ${TITLE}`, exact: true });
  await abstract.click();
  await button(page, "Let go", "Not All Attention Is All You Need").click();
  await expect(abstract).toHaveAttribute("aria-expanded", "true");
  await button(page, "Keep").click();
  await expect(abstract).toHaveAttribute("aria-expanded", "true");
  await expect(button(page, "Keep")).toBeFocused();
});

test("another tab sees what was kept and let go", async ({ page, context }) => {
  await mockOpenAlex(page);
  await page.goto(`?q=${QUERY}`);
  await expect(button(page, "Keep")).toBeVisible();
  const other = await context.newPage();
  await other.goto(`?q=${QUERY}`);
  await button(other, "Keep").click();
  await button(other, "Let go", "Not All Attention Is All You Need").click();

  await expect(keptLink(page)).toHaveText("Kept 1");
  await expect(button(page, "Keep")).toHaveAttribute("aria-pressed", "true");
  await expect(button(page, "Undo", "Not All Attention Is All You Need")).toBeVisible();
  await expect(announcer(page)).not.toContainText("Kept");
});

test("kept papers are exported from the tray", async ({ page }) => {
  await mockOpenAlex(page, (url) =>
    url.searchParams.get("search") === "two" ? { json: pageTwo } : {},
  );
  await page.goto(`?q=${QUERY}`);
  const exportButton = tray(page).getByRole("button", { name: "Export .bib" });
  await expect(exportButton).toHaveCount(0);
  await button(page, "Keep").click();
  await page.goto("?q=two");
  await button(page, "Keep", "Element-wise Attention Is All You Need").click();

  const [download] = await Promise.all([page.waitForEvent("download"), exportButton.click()]);
  expect(download.suggestedFilename()).toBe("papersieve.bib");
  const bibtex = await readFile(await download.path(), "utf8");
  expect(bibtex.match(/^@misc\{/gm)).toHaveLength(2);
  expect(bibtex).toContain("@misc{vaswani2017attention,");
});

test("the tray shows the latest papers and leads to the rest", async ({ page }) => {
  await mockOpenAlex(page);
  await page.addInitScript(() => {
    const kept = Array.from({ length: 12 }, (_, index) => ({
      keptAt: index,
      paper: {
        arxivId: `2001.000${10 + index}`,
        title: `Kept number ${index + 1}`,
        authors: [],
        abstract: null,
        posted: { year: 2020, month: 1 },
        citations: 0,
        retracted: false,
      },
    }));
    localStorage.setItem("papersieve:sieve", JSON.stringify({ version: 1, kept, letGo: [] }));
  });
  await page.goto(`?q=${QUERY}`);
  await expect(tray(page).getByRole("listitem")).toHaveCount(8);
  await expect(tray(page).getByRole("listitem").first()).toHaveText("Kept number 12");
  await expect(tray(page).getByRole("link", { name: "See all 12" })).toHaveAttribute(
    "href",
    "kept.html",
  );
});

test("on a narrow screen the header link stands in for the tray", async ({ page }) => {
  await mockOpenAlex(page);
  await page.setViewportSize({ width: 800, height: 800 });
  await page.goto(`?q=${QUERY}`);
  await button(page, "Keep").click();
  await expect(tray(page)).toBeHidden();
  await expect(keptLink(page)).toHaveText("Kept 1");
  await expect(keptLink(page)).toHaveAttribute("href", "kept.html");
});

test("the sieve stays in sight and never covers the focused control", async ({ page }) => {
  await mockOpenAlex(page);
  await page.setViewportSize({ width: 375, height: 667 });
  await page.goto(`?q=${QUERY}`);
  const last = "TransMLA: Multi-Head Latent Attention Is All You Need";
  await button(page, "Keep", last).click();
  await expect(strip(page)).toBeInViewport({ ratio: 0.95 });
  await expect(strip(page)).toContainText("5 to judge, 1 kept, 0 let go");

  // Walk back up with the keyboard: that is when a sticky bar can hide the focus.
  for (let step = 0; step < 14; step += 1) {
    await page.keyboard.press("Shift+Tab");
    const covered = await page.evaluate(() => {
      const bar = document.querySelector("#strip")?.getBoundingClientRect();
      const focused = document.activeElement?.getBoundingClientRect();
      return Boolean(bar && focused && focused.top < bar.bottom && focused.bottom > bar.top);
    });
    expect(covered).toBe(false);
  }
});
