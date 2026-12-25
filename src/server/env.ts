import { z } from "zod";
import { SAMPLE_PROBLEMS } from "./sample/problems";

const user = z
  .string()
  .regex(/^[^\s:,]+@[^\s:,]+:[\w-]{22}:[\w-]{43}$/, "expected email:salt:hash")
  .transform((entry) => {
    const [email, ...passwordHash] = entry.split(":");
    return { email: email.toLowerCase(), passwordHash: passwordHash.join(":") };
  });

// An empty line in .env.local means "not set".
const optional = z
  .string()
  .trim()
  .optional()
  .transform((value) => value || undefined);

const schema = z.object({
  SESSION_SECRET: z.string().min(32, "must be at least 32 characters"),
  AUTH_USERS: z
    .string()
    .transform((value) => value.split(",").map((entry) => entry.trim()).filter(Boolean))
    .pipe(z.array(user).min(1, "needs at least one user")),
  META_ACCESS_TOKEN: optional,
  META_APP_SECRET: optional,
  ANTHROPIC_API_KEY: optional,
  GEMINI_API_KEY: optional,
  /** Only for the browser tests, which use a stand-in for Google. */
  GEMINI_HOST: optional.pipe(z.url().optional()),
  SAMPLE_PROBLEM: optional.pipe(z.enum(SAMPLE_PROBLEMS).optional()),
});

export type Env = z.infer<typeof schema>;

export function parseEnv(source: Record<string, string | undefined>): Env {
  const result = schema.safeParse(source);
  if (result.success) return result.data;

  // Names the variable, never its value, because this message ends up in logs.
  const problems = result.error.issues.map((issue) => `${issue.path[0]?.toString()}: ${issue.message}`);
  throw new Error(`Server settings are missing or wrong. Run "npm run setup".\n${problems.join("\n")}`);
}

let cached: Env | undefined;

/** Read on first use, not on import, so "next build" works without secrets. */
export function env(): Env {
  // "npm run dev" reads .env.local again after a change, so nothing is kept there.
  if (process.env.NODE_ENV === "development") return parseEnv(process.env);
  return (cached ??= parseEnv(process.env));
}
