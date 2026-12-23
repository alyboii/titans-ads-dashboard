import { beforeAll, describe, expect, it } from "vitest";
import { parseEnv, type Env } from "@/server/env";
import { createLoginLimit } from "@/server/login-limit";
import { hashPassword, verifyPassword } from "@/server/password";
import { checkCredentials, isKnownUser } from "@/server/users";

const SECRET = "s".repeat(32);

describe("passwords", () => {
  it("accepts the right password and rejects others", async () => {
    const stored = await hashPassword("correct horse");
    expect(stored).not.toContain("correct horse");
    expect(await verifyPassword("correct horse", stored)).toBe(true);
    expect(await verifyPassword("correct horsE", stored)).toBe(false);
  });

  it("gives two users with the same password different hashes", async () => {
    expect(await hashPassword("same")).not.toBe(await hashPassword("same"));
  });
});

describe("credentials", () => {
  let users: Env["AUTH_USERS"];
  beforeAll(async () => {
    const entry = `Ada@Example.com:${await hashPassword("pw-1")}`;
    users = parseEnv({ SESSION_SECRET: SECRET, AUTH_USERS: entry }).AUTH_USERS;
  });

  it("ignores case and spaces in the email", async () => {
    expect(await checkCredentials(" ADA@example.com ", "pw-1", users)).toBe("ada@example.com");
  });

  it("rejects a wrong password and an unknown email the same way", async () => {
    expect(await checkCredentials("ada@example.com", "nope", users)).toBeNull();
    expect(await checkCredentials("eve@example.com", "pw-1", users)).toBeNull();
  });

  it("stops recognising a user who was removed from the list", () => {
    expect(isKnownUser("ada@example.com", users)).toBe(true);
    expect(isKnownUser("ada@example.com", [])).toBe(false);
  });
});

describe("server settings", () => {
  it("names the wrong setting without printing its value", () => {
    const read = () => parseEnv({ SESSION_SECRET: "too-short", AUTH_USERS: "ada:secret-value" });
    expect(read).toThrow(/SESSION_SECRET/);
    expect(read).toThrow(/AUTH_USERS/);
    expect(read).not.toThrow(/too-short|secret-value/);
  });
});

describe("login limit", () => {
  it("blocks after five tries, per key, and opens again after 15 minutes", () => {
    let time = 0;
    const limit = createLoginLimit(() => time);
    for (let i = 0; i < 4; i++) limit.recordAttempt("a");
    expect(limit.minutesBlocked("a")).toBe(0);
    limit.recordAttempt("a");
    expect(limit.minutesBlocked("a")).toBe(15);
    expect(limit.minutesBlocked("b")).toBe(0);
    time = 15 * 60_000;
    expect(limit.minutesBlocked("a")).toBe(0);
  });

  it("starts over after a successful sign-in", () => {
    const limit = createLoginLimit();
    for (let i = 0; i < 5; i++) limit.recordAttempt("a");
    limit.clear("a");
    expect(limit.minutesBlocked("a")).toBe(0);
  });
});
