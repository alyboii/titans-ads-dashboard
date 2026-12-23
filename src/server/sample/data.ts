/**
 * Invented businesses for running the dashboard without Meta access.
 * Each one shows a situation the dashboard has to handle.
 */
export type SampleCampaign = {
  id: string;
  name: string;
  objective: string;
  status: string;
  /** Typical day: money spent, price per 1000 impressions, clicks per impression, conversions per click. */
  spend: number;
  cpm: number;
  ctr: number;
  conversionRate: number;
  /** How those change over the most recent weeks, so there is something to find. */
  trend?: Partial<Record<"spend" | "cpm" | "ctr" | "conversionRate", number>>;
  /** Stopped this many days ago. */
  stopped?: number;
};

export type SampleAccount = {
  id: string;
  name: string;
  timeZone: string;
  /** "no_permission": the user is not assigned. "rate_limited": too many requests. */
  situation?: "no_permission" | "rate_limited";
  campaigns: SampleCampaign[];
};

export type SampleBusiness = {
  id: string;
  name: string;
  owned: SampleAccount[];
  client: SampleAccount[];
  /** The user is in this business, but may not list its ad accounts. */
  blocked?: true;
};

const campaign = (
  id: number,
  name: string,
  objective: string,
  [spend, cpm, ctr, conversionRate]: [number, number, number, number],
  rest: Pick<SampleCampaign, "trend" | "stopped"> & { status?: string } = {},
): SampleCampaign => ({
  id: `90${id}`,
  name,
  objective: `OUTCOME_${objective}`,
  status: "ACTIVE",
  spend,
  cpm,
  ctr,
  conversionRate,
  ...rest,
});

export const SAMPLE_BUSINESSES: SampleBusiness[] = [
  {
    id: "7001",
    name: "Velora Fitness",
    owned: [
      {
        id: "act_8001",
        name: "Velora DE",
        timeZone: "Europe/Berlin",
        campaigns: [
          campaign(1, "Winter sale, retargeting", "SALES", [210, 9.8, 0.0212, 0.058], { trend: { ctr: 0.7, spend: 1.12 } }),
          campaign(2, "Trial signup, broad", "LEADS", [165, 6.4, 0.0148, 0.071], { trend: { conversionRate: 1.22, spend: 1.25 } }),
          campaign(3, "Brand film", "AWARENESS", [90, 3.1, 0.0061, 0]),
        ],
      },
      {
        id: "act_8002",
        name: "Velora AT",
        timeZone: "Europe/Vienna",
        campaigns: [
          campaign(4, "New Year membership", "SALES", [120, 8.2, 0.0171, 0.049], { trend: { conversionRate: 1.1 } }),
          campaign(5, "Studio openings, Vienna", "LEADS", [62, 7.4, 0.0133, 0.055], { status: "PAUSED", stopped: 9 }),
          campaign(6, "App installs, lookalike", "APP_PROMOTION", [74, 5.6, 0.0119, 0.062], { status: "WITH_ISSUES", trend: { cpm: 1.24, conversionRate: 0.93 } }),
        ],
      },
      { id: "act_8003", name: "Velora PL", timeZone: "Europe/Warsaw", situation: "no_permission", campaigns: [] },
    ],
    client: [],
  },
  {
    id: "7002",
    name: "Kite Mobile",
    owned: [
      {
        id: "act_8004",
        name: "Kite EU",
        timeZone: "Europe/Amsterdam",
        situation: "rate_limited",
        campaigns: [
          campaign(7, "Prepaid SIM, students", "SALES", [185, 7.2, 0.0164, 0.044], { trend: { spend: 1.08 } }),
          campaign(8, "eSIM travel", "SALES", [140, 8.8, 0.0193, 0.051], { trend: { conversionRate: 1.15 } }),
          campaign(9, "Switch and save", "LEADS", [95, 6.9, 0.0127, 0.039], { status: "PAUSED", stopped: 5, trend: { ctr: 0.9 } }),
        ],
      },
    ],
    client: [
      {
        id: "act_8005",
        name: "Kite UK",
        timeZone: "Europe/London",
        situation: "rate_limited",
        campaigns: [campaign(10, "Family plan", "SALES", [130, 10.4, 0.0181, 0.047], { trend: { cpm: 1.12 } })],
      },
    ],
  },
  {
    id: "7003",
    name: "Harbor Coffee",
    owned: [
      {
        id: "act_8006",
        name: "Harbor webshop",
        timeZone: "Europe/Istanbul",
        campaigns: [
          campaign(11, "Subscription box", "SALES", [88, 7.7, 0.0201, 0.064], { trend: { conversionRate: 1.08 } }),
          campaign(12, "Gift cards, December", "SALES", [70, 8.1, 0.0224, 0.072], { trend: { spend: 1.6, ctr: 1.12 } }),
        ],
      },
      { id: "act_8007", name: "Harbor cafés", timeZone: "Europe/Istanbul", campaigns: [] },
    ],
    client: [],
  },
  { id: "7004", name: "Oakfield Dental", owned: [], client: [], blocked: true },
];
