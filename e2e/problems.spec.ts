import type { Page } from "@playwright/test";
import type { Problem, Report } from "@/lib/report";
import { expect, test } from "./signed-in";

const heading = (page: Page, name: string | RegExp) => page.getByRole("heading", { name });

/** Changes the report on its way to the browser. Another period makes the browser ask for one. */
async function changeReport(page: Page, change: (report: Report) => void) {
  await page.route("**/api/businesses/7001/report?*", async (route) => {
    const response = await route.fetch();
    const report: Report = await response.json();
    change(report);
    await route.fulfill({ response, json: report });
  });
  await page.goto("/");
  await expect(heading(page, "All accounts")).toBeVisible();
  await page.evaluate(() => {
    const day = (ago: number) => new Date(Date.now() - ago * 86_400_000).toISOString().slice(0, 10);
    window.history.pushState(null, "", `?since=${day(9)}&until=${day(3)}`);
  });
}
const fail = (problem: Problem) => (report: Report) => {
  for (const account of report.accounts) Object.assign(account, { campaigns: null, savedAt: null, problem });
};

test("an ended token explains who can fix it, and can be tried again", async ({ page }) => {
  await page.goto("http://localhost:3102");
  await expect(heading(page, "The connection to Meta has ended")).toBeVisible();
  await expect(page.getByText(/An admin has to add a new one on the server/)).toBeVisible();
  await expect(page.getByText(/error 190, trace/)).toBeVisible();
  // The user can still leave.
  await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
  expect((await page.request.get("http://localhost:3102/api/businesses")).status()).toBe(502);
});

test("a business whose accounts may not be listed says so, and can be left again", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Business", { exact: true }).selectOption("Oakfield Dental");
  await expect(heading(page, "No permission to list the ad accounts of Oakfield Dental")).toBeVisible();
  await expect(page.getByText(/No campaigns in/)).toHaveCount(0);
  await page.getByLabel("Business", { exact: true }).selectOption("Velora Fitness");
  await expect(page.getByRole("heading", { name: "Campaigns", exact: true })).toBeVisible();
});

test("a link to a period that Meta no longer has explains the limit", async ({ page }) => {
  await page.goto("/?since=2019-03-01&until=2019-03-14");
  await expect(heading(page, "This period cannot be shown")).toBeVisible();
  await expect(page.getByText(/Meta keeps 37 months/)).toBeVisible();
  await page.getByRole("button", { name: "Show the last 28 days" }).click();
  await expect(page.getByRole("heading", { name: "Campaigns", exact: true })).toBeVisible();
});

test("a failure of every account is not shown as an empty business", async ({ page }) => {
  await changeReport(page, fail({ kind: "token", code: 190 }));
  await expect(heading(page, "No numbers for Velora Fitness")).toBeVisible();
  await expect(page.getByText(/No campaigns in/)).toHaveCount(0);
  await expect(page.getByText("Velora DE:")).toBeVisible();
});

test("numbers that miss an account say so, and why", async ({ page }) => {
  await changeReport(page, (report) => {
    Object.assign(report.accounts[1], { campaigns: null, savedAt: null, problem: { kind: "unavailable" } });
  });
  await expect(page.getByText("Some accounts are not in these numbers")).toBeVisible();
  await expect(page.getByText("Velora AT: Meta did not answer. Try again in a minute.")).toBeVisible();
});

test("old numbers name the reason, such as an ended token", async ({ page }) => {
  await changeReport(page, (report) => {
    Object.assign(report.accounts[0], { savedAt: report.createdAt - 2 * 3_600_000, problem: { kind: "token", code: 190 } });
  });
  await expect(page.getByText("Showing saved data from 2 hours ago")).toBeVisible();
  await expect(page.getByText(/Velora DE: Meta no longer accepts the access token/)).toBeVisible();
});

test("a lost connection can be tried again", async ({ page }) => {
  await page.goto("/");
  await expect(heading(page, "All accounts")).toBeVisible();
  await page.route("**/api/**", (route) => route.abort());
  await page.getByLabel("Business", { exact: true }).selectOption("Kite Mobile");
  // The browser tries a few times by itself first.
  await expect(heading(page, "No connection to the dashboard")).toBeVisible({ timeout: 15_000 });
  await page.unroute("**/api/**");
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByText("Showing saved data from 3 hours ago")).toBeVisible();
});

test("an unknown address has a way back", async ({ page }) => {
  await page.goto("/no-such-page");
  await expect(heading(page, "This page does not exist")).toBeVisible();
  await page.getByRole("link", { name: "Go to the dashboard" }).click();
  await expect(heading(page, "All accounts")).toBeVisible();
});

test("a mistake in the app itself shows a message, not an empty page", async ({ page }) => {
  await changeReport(page, (report) => Object.assign(report.accounts[0], { campaigns: [{}] }));
  await expect(heading(page, "Something went wrong here")).toBeVisible();
  await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
  await page.unroute("**/api/businesses/7001/report?*");
  await page.reload();
  await expect(heading(page, "All accounts")).toBeVisible();
});
