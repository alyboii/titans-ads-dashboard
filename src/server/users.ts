import { env, type Env } from "./env";
import { verifyPassword } from "./password";

// Checked when the email is unknown, so both cases take the same time and
// the response does not reveal which emails exist.
const UNKNOWN_USER_HASH = `${"A".repeat(22)}:${"A".repeat(43)}`;

export function isKnownUser(email: string, users: Env["AUTH_USERS"] = env().AUTH_USERS): boolean {
  return users.some((user) => user.email === email);
}

/** Returns the signed-in email, or null if the email or password is wrong. */
export async function checkCredentials(
  email: string,
  password: string,
  users: Env["AUTH_USERS"] = env().AUTH_USERS,
): Promise<string | null> {
  const user = users.find((candidate) => candidate.email === email.trim().toLowerCase());
  const matches = await verifyPassword(password, user?.passwordHash ?? UNKNOWN_USER_HASH);
  return user && matches ? user.email : null;
}
