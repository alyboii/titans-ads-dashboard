import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { totals } from "@/lib/ads";
import { addDays, countDays, coverageProblem, firstDay, isDate, lastFullDay, withPrevious } from "@/lib/dates";
import { createAdsService } from "@/server/ads/service";
import { createSnapshots } from "@/server/ads/snapshots";
import type { Problem } from "@/lib/report";
import { MetaError } from "@/server/meta/errors";

const MINUTE = 60_000;
const NOW = Date.parse("2026-12-23T12:00:00Z");

beforeAll(() => void vi.spyOn(console, "warn").mockImplementation(() => undefined));
afterAll(() => void vi.restoreAllMocks());

describe("dates", () => {
  it("put the previous period right before this one, on the same weekdays", () => {
    const range = withPrevious({ since: "2026-11-25", until: "2026-12-22" });
    expect(range.previous).toEqual({ since: "2026-10-28", until: "2026-11-24" });
    expect(countDays(range)).toBe(28);
    expect(countDays(range.previous)).toBe(28);
  });

  it("do not slip when the clocks change or the year ends", () => {
    expect(addDays("2026-10-25", 1)).toBe("2026-10-26");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(countDays({ since: "2026-03-28", until: "2026-03-30" })).toBe(3);
  });

  it("use the last day that is over in every ad account's time zone", () => {
    const late = new Date("2026-12-23T22:30:00Z"); // already the 24th in Istanbul
    expect(lastFullDay(["Europe/Istanbul"], late)).toBe("2026-12-23");
    expect(lastFullDay(["Europe/Istanbul", "Europe/London"], late)).toBe("2026-12-22");
  });

  it("go back as far as Meta does, with room for the comparison", () => {
    const now = new Date("2026-12-23T12:00:00Z");
    expect(firstDay(now)).toBe("2023-11-24");
    // Ten days, and the ten before them.
    expect(coverageProblem({ since: "2023-12-04", until: "2023-12-13" }, now)).toBeNull();
    expect(coverageProblem({ since: "2023-12-03", until: "2023-12-12" }, now)).toMatch("37 months");
    // February has no 31st. The limit then falls later, never too early.
    expect(firstDay(new Date("2026-03-31T12:00:00Z"))).toBe("2023-03-04");
  });

  it("reject dates that do not exist", () => {
    expect(["2026-02-30", "2026-2-3", "x", "", "2026-13-01"].filter(isDate)).toEqual([]);
    expect(isDate("2028-02-29")).toBe(true);
  });
});

describe("snapshots", () => {
  function setup() {
    let time = 0;
    let answer: number | Problem = 1;
    const load = vi.fn(async () => {
      if (typeof answer === "object") throw new MetaError(answer);
      return answer;
    });
    const snapshots = createSnapshots(() => time);
    return {
      load,
      read: (options?: { refresh: boolean }) => snapshots.read("key", load, options),
      after: (minutes: number, next: number | Problem = answer) => {
        time += minutes * MINUTE;
        answer = next;
      },
    };
  }

  it("ask Meta at most every 15 minutes, and once for visitors at the same time", async () => {
    const { load, read, after } = setup();
    await Promise.all([read(), read(), read()]);
    after(14, 2);
    expect((await read()).data).toBe(1);
    expect(load).toHaveBeenCalledTimes(1);
    after(1);
    expect((await read()).data).toBe(2);
  });

  it("let Refresh ask sooner, but not more than once a minute", async () => {
    const { load, read, after } = setup();
    await read();
    await read({ refresh: true });
    expect(load).toHaveBeenCalledTimes(1);
    after(1);
    await read({ refresh: true });
    expect(load).toHaveBeenCalledTimes(2);
  });

  it("keep the old numbers and say why when Meta fails", async () => {
    const { load, read, after } = setup();
    await read();
    after(15, { kind: "rate_limit", retryAfterMinutes: 10 });
    expect(await read()).toEqual({ data: 1, savedAt: 0, problem: { kind: "rate_limit", retryAfterMinutes: 10 } });

    // Nobody asks again before Meta allows it, not even with Refresh.
    after(4);
    expect((await read({ refresh: true })).problem?.retryAfterMinutes).toBe(6);
    expect(load).toHaveBeenCalledTimes(2);

    after(6, 3);
    expect(await read()).toEqual({ data: 3, savedAt: 25 * MINUTE });
  });

  it("report the problem when there is nothing to show", async () => {
    const { read, after } = setup();
    after(0, { kind: "token" });
    await expect(read()).rejects.toMatchObject({ problem: { kind: "token" } });
  });

  it("do not hide our own bugs as Meta problems", async () => {
    const snapshots = createSnapshots();
    await expect(snapshots.read("key", () => Promise.reject(new RangeError("bug")))).rejects.toThrow(RangeError);
  });
});

describe("the service with sample data", () => {
  const service = () => createAdsService({ now: () => NOW });
  const report = async (name: string, asked = {}) => {
    const ads = service();
    const { businesses } = await ads.getBusinesses();
    return ads.getReport(businesses.find((business) => business.name === name)!.id, asked);
  };

  it("says that it is sample data", async () => {
    const { source, businesses } = await service().getBusinesses();
    expect(source).toBe("sample");
    expect(businesses.map(({ accounts }) => accounts.length)).toEqual([3, 2, 2, 0]);
  });

  it("covers the last 28 full days and the 28 before, on every day", async () => {
    const { range, accounts } = await report("Velora Fitness");
    expect(range).toEqual({
      since: "2026-11-25",
      until: "2026-12-22",
      previous: { since: "2026-10-28", until: "2026-11-24" },
    });
    for (const campaign of accounts[0].campaigns!) {
      expect(campaign.days).toHaveLength(56); // more than one page of rows
      expect(campaign.days.every((day) => day.spend > 0)).toBe(true);
    }
    expect(totals(accounts[0].campaigns!, range).cpa).toBeGreaterThan(1);
  });

  it("shows the other accounts when one is blocked", async () => {
    const { accounts } = await report("Velora Fitness");
    expect(accounts.map(({ problem }) => problem?.kind)).toEqual([undefined, undefined, "permission"]);
    expect(accounts[2].campaigns).toBeNull();
  });

  it("has numbers for the oldest period the calendar offers", async () => {
    const { range, accounts } = await report("Velora Fitness", { since: "2023-12-04", until: "2023-12-13" });
    expect(totals(accounts[0].campaigns!, range.previous).spend).toBeGreaterThan(0);
  });

  it("tells a business with a blocked account list apart from an empty one", async () => {
    const { businesses } = await service().getBusinesses();
    expect(businesses.map(({ blocked }) => blocked)).toEqual([false, false, false, true]);
    expect((await report("Oakfield Dental")).accounts).toEqual([]);
  });

  it("shows saved numbers with their age while Meta limits requests", async () => {
    const { accounts } = await report("Kite Mobile");
    for (const account of accounts) {
      expect(account.problem).toMatchObject({ kind: "rate_limit", retryAfterMinutes: 12 });
      expect(account.savedAt).toBe(NOW - 3 * 60 * MINUTE);
      expect(account.campaigns!.length).toBeGreaterThan(0);
    }
  });

  it("tells an account without campaigns apart from a blocked one", async () => {
    const { accounts } = await report("Harbor Coffee");
    expect(accounts[1]).toMatchObject({ campaigns: [], problem: null });
  });

  it("gives the same numbers every time, whatever period is asked for", async () => {
    const long = await report("Harbor Coffee");
    const short = await report("Harbor Coffee", { since: "2026-12-10", until: "2026-12-16" });
    const period = { since: "2026-12-10", until: "2026-12-16" };
    expect(totals(short.accounts[0].campaigns!, period)).toEqual(totals(long.accounts[0].campaigns!, period));
  });

  it("rejects unknown businesses and impossible periods", async () => {
    await expect(service().getReport("act_1/../me", {})).rejects.toMatchObject({ status: 404 });
    const periods = [
      { since: "2026-12-01" },
      { since: "2026-12-02", until: "2026-12-01" },
      { since: "2026-01-01", until: "2026-12-01" },
      { since: "2026-12-20", until: "2027-01-05" },
      { since: "2026-02-30", until: "2026-03-01" },
      { since: "2023-01-01", until: "2023-01-14" },
    ];
    for (const period of periods) {
      await expect(report("Velora Fitness", period)).rejects.toMatchObject({ status: 400 });
    }
  });
});

describe("the service with a token", () => {
  it("also looks for new ad accounts on Refresh, not only for new numbers", async () => {
    let time = NOW;
    const accounts = [{ id: "act_1", name: "First", currency: "EUR", timezone_name: "UTC" }];
    const fetch = vi.fn(async (input: string | URL | Request) => {
      const { pathname } = new URL(String(input));
      if (pathname.endsWith("/me/businesses")) return Response.json({ data: [{ id: "1", name: "One" }] });
      return Response.json({ data: pathname.endsWith("/owned_ad_accounts") ? accounts : [] });
    });
    const live = createAdsService({ token: "t", fetch, now: () => time });
    expect((await live.getReport("1", {})).accounts).toHaveLength(1);

    accounts.push({ id: "act_2", name: "Second", currency: "EUR", timezone_name: "UTC" });
    time += 2 * MINUTE;
    expect((await live.getReport("1", {})).accounts).toHaveLength(1);
    expect((await live.getReport("1", {}, { refresh: true })).accounts).toHaveLength(2);
  });

  it("never falls back to sample data when Meta fails", async () => {
    const fetch = vi.fn(async () => Response.json({ error: { code: 190 } }, { status: 400 }));
    const live = createAdsService({ token: "expired", fetch, now: () => NOW });
    expect(live.source).toBe("live");
    await expect(live.getBusinesses()).rejects.toMatchObject({ problem: { kind: "token" } });
    expect(fetch).toHaveBeenCalledOnce();
  });
});
