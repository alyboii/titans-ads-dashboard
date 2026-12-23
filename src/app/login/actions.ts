"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { viewPath } from "@/lib/filters";
import { loginLimit } from "@/server/login-limit";
import { startSession } from "@/server/session";
import { checkCredentials } from "@/server/users";

export type LoginState = { error?: string; email?: string };

const formSchema = z.object({
  email: z.string().trim().toLowerCase().min(1).max(254),
  password: z.string().min(1).max(200),
});

export async function signIn(_previous: LoginState, formData: FormData): Promise<LoginState> {
  const form = formSchema.safeParse(Object.fromEntries(formData));
  const typedEmail = String(formData.get("email") ?? "").slice(0, 254);
  if (!form.success) {
    return { error: "Enter your email and password.", email: typedEmail };
  }

  const { email, password } = form.data;
  const address = (await headers()).get("x-forwarded-for")?.split(",")[0].trim() ?? "local";
  const key = `${address} ${email}`;

  const minutes = loginLimit.minutesBlocked(key);
  if (minutes > 0) {
    const wait = minutes === 1 ? "1 minute" : `${minutes} minutes`;
    return { error: `Too many failed tries. Try again in ${wait}.`, email: typedEmail };
  }

  loginLimit.recordAttempt(key);
  const user = await checkCredentials(email, password);
  if (!user) {
    return { error: "The email or password is wrong.", email: typedEmail };
  }

  loginLimit.clear(key);
  await startSession(user);
  redirect(viewPath(String(formData.get("view") ?? "").slice(0, 2000)));
}
