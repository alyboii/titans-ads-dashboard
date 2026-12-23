import { NextResponse, type NextRequest } from "next/server";
import { readSession, SESSION_COOKIE } from "@/server/session";

/**
 * First gate, in front of every page and endpoint. Anything not listed here is
 * private by default, so a new route cannot be left open by accident. Pages and
 * API routes check the session again themselves, next to the data.
 */
export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const user = await readSession(request.cookies.get(SESSION_COOKIE)?.value);

  if (pathname === "/login") {
    return user ? goTo("/", request) : NextResponse.next();
  }
  if (user) return NextResponse.next();

  if (pathname === "/api" || pathname.startsWith("/api/")) {
    return NextResponse.json(
      { error: { code: "signed_out", message: "Sign in to use this endpoint." } },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
  }
  // The filters come along, so a shared link still opens its view after sign-in.
  return goTo(pathname === "/" ? `/login${request.nextUrl.search}` : "/login", request);
}

// 303 turns a POST into a GET, so an expired form does not post to the next page.
function goTo(path: string, request: NextRequest) {
  return NextResponse.redirect(new URL(path, request.url), 303);
}

export const config = {
  // Only build files and the tab icon are public.
  matcher: ["/((?!_next/static|_next/image|icon.svg).*)"],
};
