// Runs before every page request: sends signed-out users to /select-role
// and forwards the current pathname for server-side role authorization.

import { NextResponse, type NextRequest } from "next/server";
import { isPublicPath } from "@/lib/permissions";

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (isPublicPath(pathname)) return NextResponse.next();

  const cookieName = process.env.SESSION_COOKIE_NAME?.trim();
  const hasSessionCookie = cookieName
    ? Boolean(request.cookies.get(cookieName)?.value)
    : request.cookies.getAll().some((cookie) => Boolean(cookie.value));

  if (!hasSessionCookie) {
    return NextResponse.redirect(new URL("/select-role", request.url));
  }

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-pathname", pathname);

  return NextResponse.next({
    request: {
      headers: requestHeaders,
    },
  });
}

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico|.*\\..*).*)"],
};
