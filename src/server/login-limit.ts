const MAX_FAILURES = 5;
const WINDOW_MS = 15 * 60 * 1000;
const MAX_KEYS = 10_000;

type Entry = { failures: number; resetAt: number };

/**
 * Slows down password guessing. Counts live in this server's memory, so with
 * several server instances each one counts on its own. A shared store such as
 * Redis would be the next step for a larger deployment.
 */
export function createLoginLimit(now: () => number = Date.now) {
  const entries = new Map<string, Entry>();

  function current(key: string): Entry | undefined {
    const entry = entries.get(key);
    if (entry && entry.resetAt <= now()) {
      entries.delete(key);
      return undefined;
    }
    return entry;
  }

  return {
    /** Minutes until the next try is allowed, or 0 if it is allowed now. */
    minutesBlocked(key: string): number {
      const entry = current(key);
      if (!entry || entry.failures < MAX_FAILURES) return 0;
      return Math.ceil((entry.resetAt - now()) / 60_000);
    },
    /** Call before checking the password, so parallel guesses are counted too. */
    recordAttempt(key: string) {
      const entry = current(key);
      if (entry) {
        entry.failures += 1;
        return;
      }
      if (entries.size >= MAX_KEYS) {
        entries.delete(entries.keys().next().value as string);
      }
      entries.set(key, { failures: 1, resetAt: now() + WINDOW_MS });
    },
    clear(key: string) {
      entries.delete(key);
    },
  };
}

export const loginLimit = createLoginLimit();
