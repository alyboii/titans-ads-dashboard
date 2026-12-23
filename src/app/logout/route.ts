import { endSession } from "@/server/session";

/**
 * A plain form posts here, so signing out loads a fresh page. That drops all
 * campaign data the browser still held in memory. It is POST only, so a link
 * or an image on another site cannot sign anyone out.
 */
export async function POST() {
  await endSession();
  return new Response(null, { status: 303, headers: { Location: "/login" } });
}
