import "server-only";
import { env } from "../env";
import { createAdsService } from "./service";

type AdsService = ReturnType<typeof createAdsService>;

// Pages and API routes are bundled apart. Keeping the service on globalThis
// lets them share one cache instead of asking Meta twice.
const shared = globalThis as typeof globalThis & { titansAds?: { settings: string; service: AdsService } };

export function ads(): AdsService {
  const { META_ACCESS_TOKEN: token, META_APP_SECRET: appSecret, SAMPLE_PROBLEM: sampleProblem } = env();
  // "npm run dev" reads .env.local again when it changes. A new token then needs
  // a new service, because the old one holds data of the old token.
  const settings = [token, appSecret, sampleProblem].join(" ");
  if (shared.titansAds?.settings !== settings) {
    shared.titansAds = { settings, service: createAdsService({ token, appSecret, sampleProblem }) };
  }
  return shared.titansAds.service;
}
