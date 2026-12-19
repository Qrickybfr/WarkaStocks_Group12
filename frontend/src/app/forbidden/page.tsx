import Link from "next/link";
import { ShieldAlert } from "lucide-react";
import { ROLE_HOME } from "@/lib/permissions";
import { getRole } from "@/lib/session";

export default async function ForbiddenPage() {
  const role = await getRole();
  const homeHref = role ? ROLE_HOME[role] : "/select-role";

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
      <Link
        href={homeHref}
        className="inline-flex h-11 items-center rounded-lg bg-primary px-5 text-sm font-medium text-primary-foreground hover:opacity-90"
      >
        {role ? "Go to my home page" : "Go to sign in"}
      </Link>
    </main>
  );
}
