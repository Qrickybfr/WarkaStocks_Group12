import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { DevRoleAccess } from "@/components/auth/DevRoleAccess";
import { LoginForm } from "@/components/auth/LoginForm";

// Owner: Ezbel
export default function LoginPage() {
  return (
    <div className="flex flex-1 flex-col items-center justify-center px-4 py-8 sm:px-6">
      <div className="w-full max-w-[420px]">
        <div className="mb-4 flex items-center justify-between gap-2">
          <Link
            href="/select-role"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#667085] hover:text-primary"
          >
            <ArrowLeft className="size-3.5" />
            <span>Change role</span>
          </Link>
        </div>
        <Suspense fallback={null}>
          <LoginForm />
        </Suspense>
        <Suspense fallback={null}>
          <DevRoleAccess />
        </Suspense>
      </div>
    </div>
  );
}
