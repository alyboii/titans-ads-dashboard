import type { Problem } from "@/lib/report";
import { isMetaError, MetaError } from "../meta/errors";

const FRESH_MS = 15 * 60 * 1000; // Meta updates its numbers every 15 minutes
const MIN_REFRESH_MS = 60 * 1000; // for the Refresh button, protects the rate limit
const PAUSE_AFTER_ERROR_MS = 60 * 1000;
const MAX_ENTRIES = 500;

export type Snapshot<T> = {
  data: T;
  savedAt: number;
  /** Set when the last refresh failed and this is older data. */
  problem?: Problem;
};

type Entry = {
  saved?: { data: unknown; savedAt: number };
  failed?: { problem: Problem; until: number };
  loading?: Promise<unknown>;
};

/**
 * Keeps the last good answer from Meta. If a refresh fails, the dashboard still
 * has numbers to show, together with the reason and their age.
 *
 * It lives in this server's memory. After a restart, or on another server
 * instance, the first visit loads from Meta again.
 */
export function createSnapshots(now: () => number = Date.now) {
  const entries = new Map<string, Entry>();

  function entryFor(key: string): Entry {
    const entry = entries.get(key) ?? {};
    entries.delete(key); // move to the end, so the oldest key is first
    entries.set(key, entry);
    if (entries.size > MAX_ENTRIES) entries.delete(entries.keys().next().value as string);
    return entry;
  }

  /** Returns saved data while it is fresh. Throws only if there is nothing to show. */
  async function read<T>(key: string, load: () => Promise<T>, { refresh = false } = {}): Promise<Snapshot<T>> {
    const entry = entryFor(key);
    const age = entry.saved ? now() - entry.saved.savedAt : Infinity;
    const paused = entry.failed !== undefined && now() < entry.failed.until;

    if (!paused && age >= (refresh ? MIN_REFRESH_MS : FRESH_MS)) {
      // Visitors who arrive at the same time share one request.
      entry.loading ??= load()
        .then((data) => {
          entry.saved = { data, savedAt: now() };
          entry.failed = undefined;
        })
        .catch((error: unknown) => {
          if (!isMetaError(error)) throw error;
          const { problem } = error;
          const pause = Math.max(PAUSE_AFTER_ERROR_MS, (problem.retryAfterMinutes ?? 0) * 60_000);
          entry.failed = { problem, until: now() + pause };
          console.warn("Meta request failed", problem);
        })
        .finally(() => {
          entry.loading = undefined;
        });
      await entry.loading;
    }

    const problem = entry.failed && {
      ...entry.failed.problem,
      ...(entry.failed.problem.retryAfterMinutes !== undefined && {
        retryAfterMinutes: Math.max(1, Math.ceil((entry.failed.until - now()) / 60_000)),
      }),
    };
    if (entry.saved) {
      return { data: entry.saved.data as T, savedAt: entry.saved.savedAt, ...(problem && { problem }) };
    }
    throw new MetaError(problem ?? { kind: "unexpected" });
  }

  return {
    read,
    has: (key: string) => entries.get(key)?.saved !== undefined,
    seed(key: string, data: unknown, savedAt: number) {
      entryFor(key).saved = { data, savedAt };
    },
  };
}
