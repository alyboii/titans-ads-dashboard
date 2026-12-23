import "server-only";
import { getIronSession, unsealData } from "iron-session";
import { io } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { z } from "zod";
import { env } from "./env";
import { isKnownUser } from "./users";

export const SESSION_COOKIE = "titans_session";
const EIGHT_HOURS = 8 * 60 * 60;

const sessionSchema = z.object({ email: z.string() });
type Session = z.infer<typeof sessionSchema>;

function openSession(store: Awaited<ReturnType<typeof cookies>>) {
  return getIronSession<Session>(store, {
    cookieName: SESSION_COOKIE,
    password: env().SESSION_SECRET,
    ttl: EIGHT_HOURS,
    cookieOptions: {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
    },
  });
}

export async function startSession(email: string) {
  const session = await openSession(await cookies());
  session.email = email;
  await session.save();
}

export async function endSession() {
  (await openSession(await cookies())).destroy();
}

/**
 * Turns a cookie value into a signed-in email. Returns null if the cookie is
 * missing, changed, expired, or belongs to someone who is no longer a user.
 */
export async function readSession(cookie: string | undefined): Promise<string | null> {
  if (!cookie) return null;
  const { SESSION_SECRET } = env();
  const session = sessionSchema.safeParse(
    await unsealData(cookie, { password: SESSION_SECRET, ttl: EIGHT_HOURS }),
  );
  return session.success && isKnownUser(session.data.email) ? session.data.email : null;
}

/** For API routes: null means "answer 401". Runs once per request. */
export const currentUser = cache(async () => {
  // The expiry check needs the real time, so Next.js must not run it in advance.
  await io();
  return readSession((await cookies()).get(SESSION_COOKIE)?.value);
});

/** For pages: sends visitors without a session to the sign-in page. */
export async function requireUser(): Promise<string> {
  return (await currentUser()) ?? redirect("/login");
}
