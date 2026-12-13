// Runs before every page request: sends signed-out users to /login and
// users without access to /forbidden.
// NOTE: on Next.js 15 or older, name this file middleware.ts and rename the
// function to `middleware`.

import { NextResponse, type NextRequest } from "next/server";
import { ROLE_COOKIE, canAccess, isPublicPath, isRole } from "@/lib/permissions";

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (isPublicPath(pathname)) return NextResponse.next();

  const role = request.cookies.get(ROLE_COOKIE)?.value;
  if (!isRole(role)) {
    return NextResponse.redirect(new URL("/login", request.url));
  }
  if (!canAccess(role, pathname)) {
    return NextResponse.redirect(new URL("/forbidden", request.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\..*).*)"],
};
