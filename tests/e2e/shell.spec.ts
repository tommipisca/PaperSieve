import { expect, test } from "@playwright/test";

for (const path of ["index.html", "kept.html"]) {
  test(`${path} loads cleanly under the security policy`, async ({ page }) => {
    const problems: string[] = [];
    page.on("console", (message) => {
      if (message.type() === "error") problems.push(message.text());
    });
    page.on("pageerror", (error) => problems.push(error.message));

    await page.goto(path);

    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.locator("meta[http-equiv='Content-Security-Policy']")).toHaveCount(1);
    expect(problems).toEqual([]);
  });
}
