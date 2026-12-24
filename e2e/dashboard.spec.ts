import type { Page } from "@playwright/test";
import type { Report } from "@/lib/report";
import { expect, test } from "./signed-in";

const title = (page: Page) => page.getByRole("heading", { level: 1 });
const metric = (page: Page, name: string) =>
  page.getByRole("group", { name: /Choose the metric/ }).getByRole("button", { name });
const campaigns = (page: Page) => page.getByRole("region", { name: /^Campaigns/ });
const names = (page: Page) => campaigns(page).locator("tbody th button").allTextContents();
const isApi = (url: string) => url.includes("/api/");

test("the totals, the table and the API agree", async ({ page }) => {
  const report: Report = await (await page.request.get("/api/businesses/7001/report")).json();
  const { since, until } = report.range;
  const days = report.accounts.flatMap(({ campaigns }) => campaigns ?? []).flatMap(({ days }) => days);
  const spend = days.filter(({ date }) => date >= since && date <= until).reduce((sum, day) => sum + day.spend, 0);
  const text = `€${Math.round(spend).toLocaleString("en-GB")}`;

  await page.goto("/");
  await expect(metric(page, "Spend")).toContainText(text);
  await expect(campaigns(page).locator("tfoot")).toContainText(text);
  await expect(page.getByRole("button", { name: /^All accounts/ })).toContainText(text);
});

test("filters are in the address, survive a reload, and Back undoes them", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /^Velora AT/ }).click();
  await expect(title(page)).toHaveText("Velora AT");
  expect(await names(page)).toHaveLength(3);

  await page.getByLabel("Status").selectOption("Paused");
  expect(await names(page)).toEqual(["Studio openings, Vienna"]);
  await campaigns(page).getByRole("button", { name: "Studio openings, Vienna" }).click();
  await expect(title(page)).toHaveText("Studio openings, Vienna");
  await expect(page).toHaveURL(/account=act_8002.*status=PAUSED|status=PAUSED.*account=act_8002/);

  await page.reload();
  await expect(title(page)).toHaveText("Studio openings, Vienna");
  await page.goBack();
  await expect(title(page)).toHaveText("Velora AT");
  await page.goBack();
  await expect(page.getByLabel("Status")).toHaveValue("");
  await page.goBack();
  await expect(title(page)).toHaveText("All accounts");
});

test("shorter periods and other metrics need no new request", async ({ page }) => {
  await page.goto("/");
  await expect(title(page)).toBeVisible();
  const requests: string[] = [];
  page.on("request", (request) => isApi(request.url()) && requests.push(request.url()));

  const before = await metric(page, "Spend").textContent();
  await page.getByRole("button", { name: "Last 7 days" }).click();
  await expect(metric(page, "Spend")).not.toHaveText(before!);
  await metric(page, "CTR").click();
  await expect(page.getByRole("heading", { name: "CTR per day" })).toBeVisible();
  await page.getByRole("switch", { name: /Compare/ }).uncheck();
  await expect(page.getByText("CPA change")).toBeHidden();
  await expect(page.getByText(/compared with/)).toBeHidden();
  expect(requests).toEqual([]);
});

test("a custom period is chosen in the calendar", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Custom" }).click();
  const calendar = page.getByRole("dialog", { name: "Choose a period" });
  await expect(calendar.getByRole("button", { name: "Show period" })).toBeDisabled();
  // The days before today that both visible months always have: the 3rd to the 9th of last month.
  const month = calendar.getByRole("grid").first();
  await month.getByRole("button", { name: /\b3\b/ }).first().click();
  await expect(calendar.getByText("Now choose the last day")).toBeVisible();
  await month.getByRole("button", { name: /\b9\b/ }).first().click();
  await expect(calendar.getByText("7 days")).toBeVisible();

  const answered = page.waitForResponse((response) => isApi(response.url()));
  await calendar.getByRole("button", { name: "Show period" }).click();
  expect((await answered).url()).toMatch(/report\?since=\d{4}-\d{2}-03&until=\d{4}-\d{2}-09$/);
  await expect(calendar).toBeHidden();
  await expect(page.getByRole("button", { name: /^3 \w+ to 9 \w+$/ })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText(/3 \w+ to 9 \w+ \d{4}, compared with 2[4-7] \w+ (\d{4} )?to 2 \w+ \d{4}/)).toBeVisible();

  await page.getByRole("button", { name: "Last 28 days" }).click();
  await expect(page).not.toHaveURL(/since/);
});

test("the calendar shows one month on a phone, up to the current one", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await page.goto("/");
  await page.getByRole("button", { name: "Custom" }).click();
  const calendar = page.getByRole("dialog", { name: "Choose a period" });
  await expect(calendar.getByRole("grid")).toHaveCount(1);
  await expect(calendar.getByRole("button", { name: /next month/i })).toHaveAttribute("aria-disabled", "true");
  await calendar.getByRole("button", { name: /previous month/i }).click();
  await calendar.getByRole("button", { name: /\b3\b/ }).first().click();
  await calendar.getByRole("button", { name: /\b9\b/ }).first().click();
  await calendar.getByRole("button", { name: "Show period" }).click();
  await expect(page).toHaveURL(/since=\d{4}-\d{2}-03&until=\d{4}-\d{2}-09/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
});

test("dates in the address that cannot be shown are explained", async ({ page }) => {
  await page.goto("/?since=2031-01-01&until=2031-01-07");
  await expect(page.getByText("The end date is in the future.")).toBeVisible();
  await page.getByRole("button", { name: "Show the last 28 days" }).click();
  await expect(metric(page, "Spend")).toBeVisible();

  // Nonsense is treated like no dates at all.
  await page.goto("/?since=<script>&until=2026-99-99&metric=love&days=3&account=../x");
  await expect(title(page)).toHaveText("All accounts");
  await expect(page.getByRole("button", { name: "Last 28 days" })).toHaveAttribute("aria-pressed", "true");
});

test("the table sorts both ways and keeps empty values last", async ({ page }) => {
  await page.goto("/");
  const cpa = campaigns(page).getByRole("columnheader", { name: "CPA", exact: true });
  await cpa.getByRole("button").click();
  await expect(cpa).toHaveAttribute("aria-sort", "descending");
  const down = await names(page);
  await cpa.getByRole("button").click();
  await expect(cpa).toHaveAttribute("aria-sort", "ascending");
  const up = await names(page);

  expect([down.at(-1), up.at(-1)]).toEqual(["Brand film", "Brand film"]);
  expect(up.slice(0, -1)).toEqual(down.slice(0, -1).toReversed());
});

test("the chart can be read with the keyboard and as a table", async ({ page }) => {
  await page.goto("/");
  const section = page.getByRole("region", { name: "CPA per day" });
  await expect(section.locator(".recharts-line-curve").last()).toBeVisible();
  await section.locator("svg.recharts-surface").first().focus();
  await page.keyboard.press("ArrowRight");
  const tooltip = section.locator("dl");
  await expect(tooltip).toContainText("€");
  const first = await tooltip.textContent();
  await page.keyboard.press("ArrowRight");
  await expect(tooltip).not.toHaveText(first!);

  await section.getByRole("button", { name: "Table" }).click();
  await expect(section.getByRole("region", { name: "Daily values" }).locator("tbody tr")).toHaveCount(28);
});

test("the page starts with the result, and the chart shows its subject", async ({ page }) => {
  await page.goto("/");
  const headline = page.getByRole("heading", { name: /conversion/ });
  await expect(headline).toContainText(/€\d/);
  await expect(page.getByRole("heading", { name: "CPA per day" })).toBeVisible();
  await expect(page.getByText(/Biggest gap/)).toBeVisible();

  await page.getByRole("switch", { name: /Compare/ }).uncheck();
  await expect(headline).toContainText("Each conversion costs");
  await expect(page.getByText(/Biggest gap/)).toBeHidden();

  // A campaign without conversions has no CPA, so there is nothing to draw.
  await page.getByRole("button", { name: "Brand film", exact: true }).click();
  await expect(page.getByRole("heading", { name: /Each click costs/ })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Spend per day" })).toBeVisible();
});

test("What changed leads to the campaign it talks about", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Show campaign Winter sale, retargeting" }).click();
  await expect(title(page)).toHaveText("Winter sale, retargeting");
  await page.getByRole("button", { name: "Show all campaigns" }).click();
  await expect(title(page)).toHaveText("All accounts");
});

test("another business never appears with the numbers of the last one", async ({ page }) => {
  await page.goto("/");
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route("**/api/businesses/7003/report", async (route) => {
    await held;
    await route.continue();
  });
  await page.getByRole("combobox", { name: "Business" }).selectOption("Harbor Coffee");
  await expect(page.getByText("Loading ad data")).toBeAttached();
  await expect(page.getByRole("button", { name: /^Harbor webshop/ })).toBeVisible();
  await expect(metric(page, "Spend")).toBeHidden();
  await expect(page.locator("aside")).not.toContainText("€");
  release();
  await expect(page.getByText(/^Harbor Coffee, /)).toBeVisible();
});

test("accounts without data say why", async ({ page }) => {
  await page.goto("/?business=7001&account=act_8003");
  await expect(page.getByRole("heading", { name: "No permission to read Velora PL" })).toBeVisible();
  await page.getByRole("button", { name: "Show all accounts" }).click();
  await expect(page.getByRole("row", { name: /Velora PL/ })).toContainText("Not included");

  await page.goto("/?business=7003&account=act_8007");
  await expect(page.getByRole("heading", { name: "No campaigns in Harbor cafés" })).toBeVisible();

  await page.goto("/?business=7002");
  await expect(page.getByText("Showing saved data from 3 hours ago")).toBeVisible();
  await expect(page.getByText(/^Kite EU and Kite UK: Meta's request limit/)).toBeVisible();
});

test("amounts in different currencies are not added up", async ({ page }) => {
  await page.route("**/api/businesses/7001/refresh", async (route) => {
    const response = await route.fetch();
    const report: Report = await response.json();
    report.accounts[1].account.currency = "TRY";
    await route.fulfill({ response, json: report });
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Refresh" }).click();
  await expect(page.getByRole("heading", { name: "Choose one ad account" })).toBeVisible();
  await page.getByRole("button", { name: /^Velora AT/ }).click();
  await expect(metric(page, "Spend")).toContainText("TRY");
});

test("Refresh asks the server, and says so if that fails", async ({ page }) => {
  await page.goto("/");
  const asked = page.waitForRequest((request) => request.url().endsWith("/refresh"));
  await page.getByRole("button", { name: "Refresh" }).click();
  expect((await asked).method()).toBe("POST");
  await expect(page.getByText(/^Updated /)).toBeVisible();

  await page.route("**/refresh", (route) => route.abort());
  await page.getByRole("button", { name: "Refresh" }).click();
  await expect(page.getByText("Refresh failed, try again")).toBeVisible();
  await expect(metric(page, "Spend")).toBeVisible();
});

test("when the session ends, the next request leads to the sign-in page", async ({ page, context }) => {
  await page.goto("/");
  await expect(metric(page, "Spend")).toBeVisible();
  await context.clearCookies();
  await page.getByRole("button", { name: "Refresh" }).click();
  await expect(page).toHaveURL("/login");
});

for (const width of [360, 820, 1024, 1440]) {
  test(`the page never scrolls sideways at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    for (const query of ["", "?since=2026-12-01&until=2026-12-14&metric=impressions", "?account=act_8003"]) {
      await page.goto(`/${query}`);
      await expect(title(page)).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
    }
  });
}
