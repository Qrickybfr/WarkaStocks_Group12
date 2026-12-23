import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { RoleSelection } from "@/components/auth/RoleSelection";
import { ROLE_HOME, ROLE_LABEL } from "@/lib/permissions";
import { getSession } from "@/lib/session";

export const instant = false;

export default async function SelectRolePage() {
  const session = await getSession();

  if (session) {
    if (session.mustChangePassword) {
      redirect("/change-password");
    }
    const homeHref = ROLE_HOME[session.role];
    return (
      <div className="flex flex-1 flex-col items-center justify-center px-4 py-10 sm:px-6">
        <div className="w-full max-w-md rounded-2xl border border-border bg-card p-6 text-center shadow-sm sm:p-8">
          <h1 className="font-serif text-2xl font-bold tracking-tight text-foreground">
            Already signed in
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            You are currently signed in as{" "}
            <strong className="font-semibold text-foreground">
              {ROLE_LABEL[session.role]}
            </strong>
            .
          </p>
          <Link
            href={homeHref}
            className="mt-6 inline-flex min-h-11 items-center gap-2 rounded-full bg-primary px-6 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
          >
            <span>Go to my home page</span>
            <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-1 flex-col items-center justify-center px-4 py-10 sm:px-6">
      <RoleSelection />
    </div>
  );
}
