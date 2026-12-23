import { expect, test } from "./signed-in";

const ENDPOINTS = ["/api/businesses", "/api/businesses/7001/report"];

test("ad data needs a session", async ({ page, browser }) => {
  const stranger = await browser.newContext({ storageState: { cookies: [], origins: [] }, baseURL: "http://localhost:3100" });
  for (const path of ENDPOINTS) expect((await stranger.request.get(path)).status()).toBe(401);
  expect((await stranger.request.post("/api/businesses/7001/refresh")).status()).toBe(401);
  await stranger.close();

  for (const path of ENDPOINTS) {
    const response = await page.request.get(path);
    expect(response.status()).toBe(200);
    expect(response.headers()["cache-control"]).toBe("private, no-store");
  }
});

test("the report has both periods and one blocked account", async ({ page }) => {
  const report = await (await page.request.get(ENDPOINTS[1])).json();
  expect(report).toMatchObject({ source: "sample", business: { name: "Velora Fitness" } });
  expect(report.accounts[0].campaigns[0].days).toHaveLength(56);
  expect(report.accounts[2]).toMatchObject({ campaigns: null, problem: { kind: "permission", code: 200 } });
});

test("wrong requests get a clear answer", async ({ page }) => {
  const get = (query: string) => page.request.get(`/api/businesses/${query}`);
  expect((await get("999/report")).status()).toBe(404);
  const response = await get("7001/report?since=2026-12-10&until=2026-12-01");
  expect(response.status()).toBe(400);
  expect((await response.json()).error.message).toBe("The start date is after the end date.");
  // Refreshing is not something a link can trigger.
  expect((await get("7001/refresh")).status()).toBe(405);
});
