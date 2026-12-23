import { ads } from "@/server/ads";
import { endpoint } from "@/server/api";

export const GET = endpoint(() => ads().getBusinesses());
