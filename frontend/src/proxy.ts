// Runs before every page request: sends signed-out users to /select-role or /login,
// users requiring password change to /change-password, unapproved businesses to
// /pending-approval, and users without access to /forbidden.
// NOTE: on Next.js 15 or older, name this file middleware.ts and rename the
// function to `middleware`.

import { NextResponse, type NextRequest } from "next/server";
import {
  BUSINESS_STATUS_COOKIE,
  FORCE_PASSWORD_CHANGE_COOKIE,
  ROLE_COOKIE,
  canAccess,
  isBusinessStatus,
  isPublicPath,
  isRole,
} from "@/lib/permissions";

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (isPublicPath(pathname)) return NextResponse.next();

  const role = request.cookies.get(ROLE_COOKIE)?.value;
  if (!isRole(role)) {
    return NextResponse.redirect(new URL("/login", request.url));
  }

  // Enforce mandatory password change before accessing any protected route
  const mustChangePassword =
    request.cookies.get(FORCE_PASSWORD_CHANGE_COOKIE)?.value === "1";
  if (mustChangePassword) {
    return NextResponse.redirect(new URL("/change-password", request.url));
  }

  if (!canAccess(role, pathname)) {
    return NextResponse.redirect(new URL("/forbidden", request.url));
  }

  if (role !== "SUPER_ADMIN" && !pathname.startsWith("/admin")) {
    const businessStatus = request.cookies.get(BUSINESS_STATUS_COOKIE)?.value;
    if (businessStatus === "PENDING") {
      return NextResponse.redirect(new URL("/pending-approval", request.url));
    }
    if (businessStatus === "SUSPENDED") {
      return NextResponse.redirect(
        new URL("/pending-approval?status=suspended", request.url),
      );
    }
    if (!isBusinessStatus(businessStatus)) {
      return NextResponse.redirect(
        new URL("/login?reason=session", request.url),
      );
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\..*).*)"],
};
