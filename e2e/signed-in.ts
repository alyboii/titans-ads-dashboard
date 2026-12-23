import { test as base, type BrowserContext } from "@playwright/test";
import { TEST_USER } from "./test-user";

type State = Awaited<ReturnType<BrowserContext["storageState"]>>;

/** Signs in once per worker instead of once per test, because checking a password is slow on purpose. */
export const test = base.extend<object, { session: State }>({
  session: [
    async ({ browser }, provide) => {
      const page = await browser.newPage({ baseURL: "http://localhost:3100" });
      await page.goto("/login");
      await page.getByLabel("Email").fill(TEST_USER.email);
      await page.getByLabel("Password").fill(TEST_USER.password);
      await page.getByRole("button", { name: "Sign in" }).click();
      await page.getByRole("heading", { name: "All accounts" }).waitFor();
      const state = await page.context().storageState();
      await page.close();
      await provide(state);
    },
    { scope: "worker" },
  ],
  storageState: ({ session }, provide) => provide(session),
});
export { expect } from "@playwright/test";
