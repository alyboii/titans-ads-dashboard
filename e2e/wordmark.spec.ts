import { expect, test } from "@playwright/test";

const falling = "[data-falling]";
const wordmark = ".falling-wordmark > :first-child";

test("the letters fall, then the real text takes over", async ({ page }) => {
  await page.goto("/login");
  await expect(page.locator(`${falling} span`)).toHaveCount(11);
  await expect(page.locator(wordmark)).toBeHidden();

  // The form does not wait for the animation.
  await page.getByLabel("Email").fill("typed@while.falling");

  await expect(page.locator(falling)).toHaveCount(0);
  await expect(page.locator(wordmark)).toBeVisible();
  await expect(page.getByLabel("Email")).toHaveValue("typed@while.falling");
});

test("people who prefer less motion see the wordmark right away", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/login");
  await expect(page.locator(wordmark)).toBeVisible();
  await page.waitForTimeout(500);
  await expect(page.locator(falling)).toHaveCount(0);
});

test("the wordmark still appears if the physics engine cannot load", async ({ page }) => {
  const engine: string[] = [];
  await page.route("**/_next/static/chunks/*.js", async (route) => {
    const response = await route.fetch();
    const body = await response.text();
    if (!body.includes("positionIterations")) return route.fulfill({ response, body });
    engine.push(route.request().url());
    return route.abort();
  });
  await page.goto("/login");
  await expect(page.locator(wordmark)).toBeVisible();
  expect(engine.length).toBeGreaterThan(0);
  await expect(page.locator(falling)).toHaveCount(0);
});
