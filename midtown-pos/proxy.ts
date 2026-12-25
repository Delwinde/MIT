import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, verifySession } from "./lib/session";

/**
 * First line of defence: anyone without a valid signed cookie is sent to /login.
 * Every page and server action ALSO re-checks the user against the database,
 * so this is a convenience, not the only protection.
 */
export async function proxy(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  const claims = await verifySession(req.cookies.get(SESSION_COOKIE)?.value);
  if (claims) return NextResponse.next();

  const url = req.nextUrl.clone();
  url.pathname = "/login";
  url.search = pathname === "/" ? "" : `?next=${encodeURIComponent(pathname + search)}`;
  return NextResponse.redirect(url);
}

export const config = {
  matcher: [
    // everything except the public pages and static assets
    "/((?!login|setup|api/health|_next/static|_next/image|icons|favicon.ico|manifest.webmanifest|sw.js|robots.txt).*)",
  ],
};
