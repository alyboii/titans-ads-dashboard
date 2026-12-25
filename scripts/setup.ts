// Creates .env.local with a random session secret and one demo user.
// The password goes to demo-access.local.md. Git ignores both files.
import { randomBytes } from "node:crypto";
import { existsSync, writeFileSync } from "node:fs";
import { hashPassword } from "../src/server/password.ts";

const ENV_FILE = ".env.local";
const ACCESS_FILE = "demo-access.local.md";

if (existsSync(ENV_FILE)) {
  console.error(`${ENV_FILE} already exists. Delete it first if you want a new secret and password.`);
  process.exit(1);
}

const email = (process.argv[2] ?? "demo@titans.example").toLowerCase();
const password = randomBytes(12).toString("base64url");
const privateFile = { mode: 0o600 };

writeFileSync(
  ENV_FILE,
  [
    "# Private. Do not commit.",
    `SESSION_SECRET=${randomBytes(32).toString("base64url")}`,
    `AUTH_USERS=${email}:${await hashPassword(password)}`,
    "",
    "# Optional. Empty: sample data, and no summary by an AI model. See .env.example.",
    "META_ACCESS_TOKEN=",
    "ANTHROPIC_API_KEY=",
    "GEMINI_API_KEY=",
    "",
  ].join("\n"),
  privateFile,
);
writeFileSync(
  ACCESS_FILE,
  `# Demo access\n\nPrivate. Send this separately from the code.\n\n- Email: ${email}\n- Password: ${password}\n`,
  privateFile,
);

console.log(`Created ${ENV_FILE}. The sign-in details are in ${ACCESS_FILE}.`);
