import { expect, test, type Page } from "@playwright/test";
import { TEST_USER } from "./test-user";

async function signIn(page: Page, email = TEST_USER.email, password = TEST_USER.password) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
}

const dashboard = (page: Page) => page.getByRole("heading", { name: "All accounts" });

test("without a session, pages redirect and endpoints answer 401", async ({ page, request }) => {
  for (const path of ["/", "/campaigns", "/login/other"]) {
    await page.goto(path);
    await expect(page).toHaveURL("/login");
  }
  for (const path of ["/api", "/api/campaigns", "/api/not/written/yet"]) {
    const response = await request.get(path);
    expect(response.status()).toBe(401);
    expect(await response.json()).toMatchObject({ error: { code: "signed_out" } });
  }
});

test("the server never sends dashboard content to a signed-out visitor", async ({ request }) => {
  const requests: Record<string, string>[] = [
    {},
    { RSC: "1" },
    { RSC: "1", "Next-Router-Prefetch": "1" },
  ];
  for (const headers of requests) {
    const response = await request.get("/", { headers, maxRedirects: 0 });
    expect(response.status()).toBe(303);
    expect(await response.text()).not.toContain("All accounts");
  }
});

test("a wrong password shows an error and keeps the email", async ({ page }) => {
  await signIn(page, TEST_USER.email, "wrong");
  await expect(page.locator("#login-error")).toHaveText("The email or password is wrong.");
  await expect(page.getByLabel("Email")).toHaveValue(TEST_USER.email);
  await expect(page.getByLabel("Password")).toHaveValue("");
  await expect(page).toHaveURL("/login");
});

test("signing in opens the dashboard with a protected cookie", async ({ page, context }) => {
  await signIn(page);
  await expect(dashboard(page)).toBeVisible();
  await expect(page.getByText(TEST_USER.email)).toBeVisible();

  const [cookie] = (await context.cookies()).filter((c) => c.name === "titans_session");
  expect(cookie).toMatchObject({ httpOnly: true, secure: true, sameSite: "Lax" });
  expect(cookie.value).not.toContain("titans.example");

  // Next.js can keep earlier screens in the page, so make sure the password is gone.
  const leftovers = await page.evaluate(() =>
    [...document.querySelectorAll<HTMLInputElement>("input[type=password]")].map((i) => i.value),
  );
  expect(leftovers.join("")).toBe("");

  await page.goto("/login");
  await expect(page).toHaveURL("/");
});

test("a shared link opens its view after sign-in", async ({ page }) => {
  await page.goto("/?business=7003&metric=cpa");
  await expect(page).toHaveURL("/login?business=7003&metric=cpa");
  await page.getByLabel("Email").fill(TEST_USER.email);
  // A failed try must not lose the view.
  await page.getByLabel("Password").fill("wrong");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.locator("#login-error")).toBeVisible();
  await page.getByLabel("Password").fill(TEST_USER.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL("/?business=7003&metric=cpa");
  await expect(page.getByText(/^Harbor Coffee, /)).toBeVisible();
  await expect(page.getByRole("heading", { name: "CPA per day" })).toBeVisible();
});

test("signing out ends the session, also for the Back button", async ({ page }) => {
  await signIn(page);
  await expect(dashboard(page)).toBeVisible();

  // Only a POST signs out, so a link on another site cannot do it.
  expect((await page.request.get("/logout")).status()).toBe(405);

  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL("/login");
  await page.goBack();
  await expect(page).toHaveURL("/login");
  await expect(dashboard(page)).toBeHidden();
  expect((await page.request.get("/api/campaigns")).status()).toBe(401);
});

test("a changed cookie is not accepted", async ({ page, context }) => {
  await signIn(page);
  await expect(dashboard(page)).toBeVisible();
  const [cookie] = (await context.cookies()).filter((c) => c.name === "titans_session");
  const middle = Math.floor(cookie.value.length / 2);
  const changed = cookie.value[middle] === "a" ? "b" : "a";
  const value = cookie.value.slice(0, middle) + changed + cookie.value.slice(middle + 1);
  await context.addCookies([{ ...cookie, value }]);
  await page.goto("/");
  await expect(page).toHaveURL("/login");
});

test("five failed tries block the sixth", async ({ page }) => {
  await page.goto("/login");
  for (let i = 0; i < 6; i++) {
    await page.getByLabel("Email").fill("guess@titans.example");
    await page.getByLabel("Password").fill(`guess-${i}`);
    const answered = page.waitForResponse((r) => r.request().method() === "POST");
    await page.getByRole("button", { name: "Sign in" }).click();
    await answered;
    await expect(page.getByRole("button", { name: "Sign in" })).toBeEnabled();
  }
  await expect(page.locator("#login-error")).toHaveText(/Too many failed tries. Try again in 1\d minutes./);
});

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });
  test("sign-in still works", async ({ page }) => {
    await signIn(page);
    await expect(page).toHaveURL("/");
  });
});

for (const width of [360, 820, 1440]) {
  test(`nothing overflows at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    const overflow = () =>
      page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    await page.goto("/login");
    expect(await overflow()).toBeLessThanOrEqual(0);
    await signIn(page);
    await expect(dashboard(page)).toBeVisible();
    expect(await overflow()).toBeLessThanOrEqual(0);
  });
}
