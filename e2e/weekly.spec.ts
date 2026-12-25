import { expect, test } from "./signed-in";

test("the weekly report opens for the account in view and agrees with the dashboard", async ({ page }) => {
  await page.goto("/?account=act_8001&days=7");
  const strip = page.getByRole("group", { name: /Choose the metric/ });
  const headline = await page.getByRole("main").getByRole("heading", { level: 2 }).first().textContent();
  const shown = await strip.getByRole("button", { name: "Spend" }).innerText();
  const spend = /€[\d,]+/.exec(shown)![0];

  await page.getByRole("link", { name: "Weekly report" }).click();
  await expect(page).toHaveURL("/weekly?business=7001&account=act_8001");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Velora DE");
  await expect(page.getByRole("heading", { level: 2 })).toHaveText(headline!);
  await expect(page.getByRole("article").locator("dl")).toContainText(spend);
  await expect(page.getByRole("article").locator("tfoot")).toContainText(spend);

  const printed = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  await page.emulateMedia({ media: "print" });
  expect(await printed()).toBe("rgb(255, 255, 255)");
  await page.emulateMedia({ media: null });

  await page.getByRole("link", { name: "Back to the dashboard" }).click();
  await expect(strip).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Velora DE");
  // The report is now hidden, not gone. Its white paper must not reach a printed dashboard.
  await page.emulateMedia({ media: "print" });
  expect(await printed()).toBe("rgb(21, 21, 21)");
});

test("it says what is missing, what is old and that the numbers are invented", async ({ page }) => {
  await page.goto("/weekly?business=7001");
  const report = page.getByRole("article");
  await expect(report).toContainText("Velora PL: No access.");
  await expect(report).toContainText("Sample data. The businesses and all numbers are invented.");
  await page.goto("/weekly?business=7002");
  await expect(report).toContainText("Some numbers could not be updated. They are from 3 hours ago.");
  await page.goto("/weekly?business=7004");
  await expect(report).toContainText("No numbers for this week");
});

test("it prints on one page, without the buttons", async ({ page }) => {
  await page.goto("/weekly");
  await expect(page.getByRole("button", { name: "Print or save as PDF" })).toBeVisible();
  await page.emulateMedia({ media: "print" });
  await expect(page.getByRole("button", { name: "Print or save as PDF" })).toBeHidden();
  const pdf = (await page.pdf({ preferCSSPageSize: true })).toString("latin1");
  expect(pdf.match(/\/Type\s*\/Page\b/g)).toHaveLength(1);
});

test("it needs a session", async ({ browser }) => {
  const stranger = await browser.newContext({ storageState: { cookies: [], origins: [] }, baseURL: "http://localhost:3100" });
  const page = await stranger.newPage();
  await page.goto("/weekly?business=7001");
  await expect(page).toHaveURL("/login");
  await stranger.close();
});
