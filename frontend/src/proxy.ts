// Runs before every page and API request:
// - Strips any client-supplied proxy secret header and injects the server-only
//   PROXY_SECRET on /api/* requests forwarded by Next.js rewrites (never redirects /api/*).
// - Sends signed-out users to /select-role on protected pages and forwards the
//   current pathname for server-side role authorization.

import { NextResponse, type NextRequest } from "next/server";
import { isPublicPath } from "@/lib/permissions";

const PROXY_SECRET_HEADER = "x-warka-proxy-secret";

function buildSanitizedHeaders(request: NextRequest): Headers {
  const requestHeaders = new Headers(request.headers);
  requestHeaders.delete(PROXY_SECRET_HEADER);
  return requestHeaders;
}

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const requestHeaders = buildSanitizedHeaders(request);

  if (pathname === "/api" || pathname.startsWith("/api/")) {
    const proxySecret = process.env.PROXY_SECRET?.trim();
    if (proxySecret) {
      requestHeaders.set(PROXY_SECRET_HEADER, proxySecret);
    }
    return NextResponse.next({
      request: {
        headers: requestHeaders,
      },
    });
  }

  if (isPublicPath(pathname)) {
    return NextResponse.next({
      request: {
        headers: requestHeaders,
      },
    });
  }

  const cookieName = process.env.SESSION_COOKIE_NAME?.trim();
  const hasSessionCookie = cookieName
    ? Boolean(request.cookies.get(cookieName)?.value)
    : request.cookies.getAll().some((cookie) => Boolean(cookie.value));

  if (!hasSessionCookie) {
    return NextResponse.redirect(new URL("/select-role", request.url));
  }

  requestHeaders.set("x-pathname", pathname);

  return NextResponse.next({
    request: {
      headers: requestHeaders,
    },
  });
}

export const config = {
  matcher: ["/api/:path*", "/((?!_next/static|_next/image|favicon.ico|.*\\..*).*)"],
};
