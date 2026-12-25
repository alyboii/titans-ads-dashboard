import { defineConfig } from "@playwright/test";
import { TEST_USER } from "./e2e/test-user";
import { hashPassword } from "./src/server/password";

const baseURL = "http://localhost:3100";
const FAKE_MODELS = "http://localhost:3190";

export default (async () => {
  const shared = {
    SESSION_SECRET: "browser-tests-only-0123456789abcdef",
    AUTH_USERS: `${TEST_USER.email}:${await hashPassword(TEST_USER.password)}`,
    // Always sample data and never a real bill, even if .env.local has real keys.
    META_ACCESS_TOKEN: "",
    ANTHROPIC_API_KEY: "",
    GEMINI_API_KEY: "",
    SAMPLE_PROBLEM: "",
  };
  /** The same build with other settings. The session cookie works on every port. */
  const app = (port: number, settings: Partial<typeof shared> & { ANTHROPIC_BASE_URL?: string; GEMINI_HOST?: string } = {}) => ({
    command: `npm run start -- -p ${port}`,
    url: `http://localhost:${port}/login`,
    env: { ...shared, ...settings },
  });

  return defineConfig({
    testDir: "e2e",
    fullyParallel: true,
    reporter: "list",
    // Uses the installed Chrome, so there is no separate browser download.
    use: { baseURL, channel: "chrome" },
    webServer: [
      app(3100),
      app(3101, { ANTHROPIC_API_KEY: "test-key", ANTHROPIC_BASE_URL: FAKE_MODELS }),
      app(3102, { SAMPLE_PROBLEM: "token" }),
      app(3103, { GEMINI_API_KEY: "test-key", GEMINI_HOST: FAKE_MODELS }),
      { command: "node --disable-warning=ExperimentalWarning e2e/fake-models.ts 3190", url: FAKE_MODELS },
    ],
  });
})();
