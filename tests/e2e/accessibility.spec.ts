import { AxeBuilder } from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { mockOpenAlex, QUERY, respondWith, TITLE } from "./support.ts";

const SECOND = "Attention Is All You Need In Speech Separation";
const LONG_TITLE = "Pneumonoultramicroscopicsilicovolcanoconiosis".repeat(3).slice(0, 120);

const button = (page: Page, action: string, title = TITLE) =>
  page.getByRole("button", { name: `${action}: ${title}`, exact: true });

/** How far the page scrolls sideways; a scroll bar of its own does not count. */
const overflow = (page: Page) =>
  page.evaluate(() => {
    const { scrollWidth, clientWidth } = document.documentElement;
    return scrollWidth - clientWidth;
  });

async function openHome(page: Page) {
  await mockOpenAlex(page);
  await page.goto("./");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
}

async function openResults(page: Page) {
  await mockOpenAlex(page);
  await page.goto(`?q=${QUERY}`);
  await button(page, "Keep").click();
  await button(page, "Let go", SECOND).click();
  await button(page, "Read full abstract").click();
  await expect(button(page, "Undo", SECOND)).toBeVisible();
}

async function openKept(page: Page) {
  await mockOpenAlex(page);
  await page.goto(`?q=${QUERY}`);
  await button(page, "Keep").click();
  await page.goto("kept.html");
  await expect(button(page, "Remove")).toBeVisible();
}

async function openKeptEmpty(page: Page) {
  await mockOpenAlex(page);
  await page.goto("kept.html");
  await expect(page.getByText("No kept papers yet.")).toBeVisible();
}

async function openDailyLimit(page: Page) {
  await mockOpenAlex(page, () => ({ status: 429, json: { reason: "daily_budget" } }));
  await page.goto("?q=prime+gaps");
  await expect(page.locator("#message").getByText("You've used today's")).toBeVisible();
}

const states = {
  home: openHome,
  results: openResults,
  "kept papers": openKept,
  "no kept papers": openKeptEmpty,
  "daily limit": openDailyLimit,
};

for (const colorScheme of ["light", "dark"] as const) {
  test.describe(`in ${colorScheme} colors`, () => {
    // Reduced motion, so that no color is measured halfway through a change.
    test.use({ colorScheme, contextOptions: { reducedMotion: "reduce" } });

    for (const [name, open] of Object.entries(states)) {
      test(`axe finds nothing wrong: ${name}`, async ({ page }) => {
        await open(page);
        const { violations } = await new AxeBuilder({ page })
          .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
          .analyze();
        const summary = violations.map(({ id, nodes }) => ({
          id,
          nodes: nodes.map(({ html, failureSummary }) => ({ html, failureSummary })),
        }));
        expect(summary).toEqual([]);
      });
    }
  });
}

test.describe("at 320px", () => {
  test.use({ viewport: { width: 320, height: 640 } });

  for (const [name, open] of Object.entries(states)) {
    test(`nothing scrolls sideways: ${name}`, async ({ page }) => {
      await open(page);
      expect(await overflow(page)).toBe(0);
    });
  }

  test("a very long word wraps in every place a title appears", async ({ page }) => {
    await mockOpenAlex(page, () => ({ json: respondWith([{ title: LONG_TITLE }]) }));
    await page.goto("?q=long");
    await expect(button(page, "Keep", LONG_TITLE)).toBeVisible();
    expect(await overflow(page)).toBe(0);
    await button(page, "Let go", LONG_TITLE).click();
    await expect(button(page, "Undo", LONG_TITLE)).toBeVisible();
    expect(await overflow(page)).toBe(0);
    await button(page, "Undo", LONG_TITLE).click();
    await button(page, "Keep", LONG_TITLE).click();
    await page.goto("kept.html");
    await expect(button(page, "Remove", LONG_TITLE)).toBeVisible();
    expect(await overflow(page)).toBe(0);
  });
});

test("everything works from the keyboard", async ({ page, browserName }) => {
  test.skip(browserName === "webkit", "WebKit does not move to links with Tab by default");
  await mockOpenAlex(page);
  await page.goto("./");

  const tabTo = async (target: ReturnType<typeof button>) => {
    for (let step = 0; step < 40; step += 1) {
      if (await target.evaluate((element) => element === document.activeElement)) return;
      await page.keyboard.press("Tab");
    }
    throw new Error("Tab never reached the control");
  };

  await tabTo(page.getByLabel("Search arXiv papers"));
  await page.keyboard.type(QUERY);
  await page.keyboard.press("Enter");
  await expect(page.locator("#result-count")).toBeFocused();

  const abstract = button(page, "Read full abstract");
  await tabTo(abstract);
  await page.keyboard.press("Enter");
  await expect(abstract).toHaveAttribute("aria-expanded", "true");

  await tabTo(button(page, "Keep"));
  await page.keyboard.press("Space");
  await expect(button(page, "Keep")).toHaveAttribute("aria-pressed", "true");

  await tabTo(button(page, "Let go", SECOND));
  await page.keyboard.press("Enter");
  await expect(button(page, "Undo", SECOND)).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(button(page, "Let go", SECOND)).toBeFocused();

  await page.reload();
  await tabTo(page.getByRole("link", { name: "Kept 1" }));
  await page.keyboard.press("Enter");
  await expect(button(page, "Remove")).toBeVisible();
});

test("forced colors keep the sieve and the buttons readable", async ({ page }) => {
  await page.emulateMedia({ forcedColors: "active", reducedMotion: "reduce" });
  test.skip(
    !(await page.evaluate(() => matchMedia("(forced-colors: active)").matches)),
    "This browser cannot emulate forced colors",
  );
  await openResults(page);

  const looks = await page.locator(".hole").evaluateAll((holes) =>
    ["kept", "let-go", "unjudged"].map((state) => {
      const hole = holes.find((candidate) => candidate.getAttribute("data-state") === state);
      if (!hole) throw new Error(`No hole is ${state}`);
      // Not the background: forced colors may replace it.
      const { inlineSize, borderStyle, borderWidth } = getComputedStyle(hole);
      return [inlineSize, borderStyle, borderWidth].join();
    }),
  );
  expect(new Set(looks).size).toBe(3);

  // Without a border, forced colors leave a button looking like plain text.
  const keep = button(page, "Keep");
  await expect(keep).not.toHaveCSS("border-top-style", "none");
  await expect(keep).not.toHaveCSS("border-top-width", "0px");
  const go = page.getByRole("button", { name: "Search", exact: true });
  await expect(go).not.toHaveCSS("border-top-style", "none");
  await expect(go).not.toHaveCSS("border-top-width", "0px");

  // The check mark shows what is kept, because forced colors remove the gold.
  const mark = (title: string) =>
    button(page, "Keep", title).evaluate(
      (element) => getComputedStyle(element, "::before").content,
    );
  expect(await mark(TITLE)).not.toBe(await mark("Not All Attention Is All You Need"));
});

for (const reducedMotion of ["reduce", "no-preference"] as const) {
  test(`view transitions respect reduced motion: ${reducedMotion}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion });
    await mockOpenAlex(page);
    await page.addInitScript(() => {
      if (!("startViewTransition" in document)) return;
      const start = document.startViewTransition.bind(document);
      document.startViewTransition = (update) => {
        document.documentElement.dataset.transitions = "used";
        return start(update);
      };
    });
    await page.goto("./");
    const supported = await page.evaluate(() => "startViewTransition" in document);
    test.skip(!supported, "This browser has no view transitions");
    await page.getByLabel("Search arXiv papers").fill(QUERY);
    await page.keyboard.press("Enter");
    await expect(button(page, "Keep")).toBeVisible();
    const used = await page.evaluate(() => document.documentElement.dataset.transitions);
    expect(used).toBe(reducedMotion === "reduce" ? undefined : "used");
  });
}
