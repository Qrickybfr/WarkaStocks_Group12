import Link from "next/link";
import { ShieldAlert } from "lucide-react";
import { BackToOwnerButton } from "@/components/auth/BackToOwnerButton";
import { ROLE_HOME, hasBothStaffRoles } from "@/lib/permissions";
import { getSession } from "@/lib/session";

export const instant = false;

export default async function ForbiddenPage() {
  const session = await getSession();
  const role = session?.role ?? null;
  const realRole = session?.realRole ?? role;
  const realRoles = session?.realRoles;
  const homeHref = role ? ROLE_HOME[role] : "/select-role";
  const showBackToOwner =
    realRole === "BUSINESS_ADMIN" && role !== "BUSINESS_ADMIN";
  const isDualStaff = hasBothStaffRoles(realRole, realRoles);
  const otherStaffRole = role === "STOREKEEPER" ? "SALES_REP" : "STOREKEEPER";
  const otherStaffLabel =
    otherStaffRole === "SALES_REP"
      ? "Go to Sales Representative's page"
      : "Go to Storekeeper's page";

  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 p-6 text-center">
      <div className="flex size-14 items-center justify-center rounded-full bg-danger-soft text-danger">
        <ShieldAlert className="size-7" />
      </div>
      <h1 className="text-2xl font-semibold">You do not have access to this page</h1>
      <p className="max-w-md text-sm text-muted-foreground">
        Your role cannot open this page. Go back to your home page, or sign in
        with a different account.
      </p>
      <div className="flex flex-wrap items-center justify-center gap-3">
        {showBackToOwner && <BackToOwnerButton />}
        {isDualStaff && role && (
          <BackToOwnerButton
            targetRole={otherStaffRole}
            label={otherStaffLabel}
          />
        )}
        <Link
          href={homeHref}
          className="inline-flex h-11 items-center rounded-lg bg-primary px-5 text-sm font-medium text-primary-foreground hover:opacity-90"
        >
          {role ? "Go to my home page" : "Go to sign in"}
        </Link>
      </div>
    </main>
  );
}
