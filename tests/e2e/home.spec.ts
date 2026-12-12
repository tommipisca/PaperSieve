import { expect, test } from "@playwright/test";

const origin = "http://localhost:4173";

test("the search is ready on the first screen", async ({ page }) => {
  await page.goto("./");
  const search = page.getByRole("search");
  await expect(search.getByLabel("Search arXiv papers")).toBeVisible();
  await expect(search.getByLabel("Author")).toBeVisible();
  await expect(search.getByLabel("Field").getByRole("option").first()).toHaveText("All fields");
  await expect(search.getByLabel("Field").getByRole("option")).toHaveCount(12);
  await expect(search.getByLabel("Sort")).toBeHidden();

  for (const viewport of [
    { width: 1280, height: 720 },
    { width: 375, height: 667 },
  ]) {
    await page.setViewportSize(viewport);
    await expect(search.getByRole("button", { name: "Search" })).toBeInViewport({ ratio: 1 });
  }
});

test("the example searches are ordinary links", async ({ page }) => {
  await page.goto("./");
  for (const [name, query] of [
    ["graph neural networks", "graph+neural+networks"],
    ["prime gaps", "prime+gaps"],
    ["dark matter halo", "dark+matter+halo"],
  ] as const) {
    await expect(page.getByRole("link", { name })).toHaveAttribute("href", `?q=${query}`);
  }
});

for (const path of ["index.html", "kept.html"]) {
  test(`${path} asks other sites for nothing`, async ({ page }) => {
    const outside: string[] = [];
    page.on("request", (request) => {
      if (!request.url().startsWith(origin)) outside.push(request.url());
    });
    await page.goto(path, { waitUntil: "networkidle" });
    expect(outside).toEqual([]);
  });
}
