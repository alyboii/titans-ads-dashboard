import type { Page } from "@playwright/test";
import { expect, test } from "./signed-in";

const WITH_CLAUDE = "http://localhost:3101";
const button = (page: Page) => page.getByRole("button", { name: /Claude/ });
const summary = (page: Page) => page.getByRole("article", { name: "Summary by Claude" });
const points = (page: Page) => page.getByRole("button", { name: "Show campaign" });

test("without a key the points by fixed rules stay, and nothing offers a summary", async ({ page }) => {
  await page.goto("/");
  await expect(points(page).first()).toBeVisible();
  await expect(page.getByText(/Written by fixed rules/)).toBeVisible();
  await expect(page.getByRole("button", { name: /Summarize/ })).toHaveCount(0);
  expect((await page.request.post("/api/businesses/7001/summary")).status()).toBe(404);
});

test("Claude writes only after a click, and the text belongs to one view", async ({ page }) => {
  const requests: string[] = [];
  page.on("request", (request) => request.url().includes("/summary") && requests.push(request.url()));
  await page.goto(WITH_CLAUDE);
  await expect(button(page)).toHaveText("Summarize with Claude");
  expect(requests).toHaveLength(0);

  await button(page).click();
  await expect(button(page)).toHaveText("Claude is writing…");
  await expect(summary(page)).toContainText("Each conversion now costs €");
  await expect(summary(page)).toContainText("Worth checking");
  await expect(points(page).first()).toBeVisible();
  const whole = await summary(page).getByRole("heading", { level: 3 }).textContent();

  // Another period has other figures, so the old text must not stay next to them.
  await page.getByRole("button", { name: "Last 7 days" }).click();
  await expect(summary(page)).toHaveCount(0);
  await button(page).click();
  await expect(summary(page)).toBeVisible();
  await expect(summary(page).getByRole("heading", { level: 3 })).not.toHaveText(whole!);

  await page.getByRole("button", { name: "Last 28 days" }).click();
  await expect(summary(page).getByRole("heading", { level: 3 })).toHaveText(whole!);
  expect(requests).toHaveLength(2);
});

test("a wrong figure or a refused key shows a reason instead of a text", async ({ page }) => {
  await page.goto(`${WITH_CLAUDE}/?business=7002`);
  await button(page).click();
  await expect(page.getByText(/did not pass the check against the numbers/)).toBeVisible();
  await expect(page.getByText("98765")).toHaveCount(0);
  await expect(button(page)).toHaveText("Try Claude again");

  await page.goto(`${WITH_CLAUDE}/?business=7003`);
  await button(page).click();
  await expect(page.getByText(/Claude did not accept the request. An admin has to check its API key/)).toBeVisible();
  await expect(points(page).first()).toBeVisible();
});

test("Gemini takes Claude's place when only its key is set", async ({ page }) => {
  const offered = page.getByRole("button", { name: /Gemini/ });
  await page.goto("http://localhost:3103");
  await expect(offered).toHaveText("Summarize with Gemini");
  await offered.click();
  const text = page.getByRole("article", { name: "Summary by Gemini" });
  await expect(text).toContainText("Each conversion now costs €");
  await expect(text).toContainText("Gemini only writes the wording and can be wrong");

  await page.goto("http://localhost:3103/?business=7003");
  await offered.click();
  await expect(page.getByText(/Gemini did not accept the request/)).toBeVisible();
});

test("the summary endpoint needs a session and is not triggered by a link", async ({ page, browser }) => {
  const url = `${WITH_CLAUDE}/api/businesses/7001/summary`;
  const stranger = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  expect((await stranger.request.post(url)).status()).toBe(401);
  await stranger.close();
  expect((await page.request.get(url)).status()).toBe(405);
  expect((await page.request.post(`${WITH_CLAUDE}/api/businesses/999/summary`)).status()).toBe(404);
});
