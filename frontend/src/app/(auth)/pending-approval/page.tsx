import { Suspense } from "react";
import { PendingApprovalView } from "@/components/auth/PendingApprovalView";

export default function PendingApprovalPage() {
  return (
    <div className="flex flex-1 flex-col items-center justify-center px-4 py-8 sm:px-6">
      <Suspense fallback={null}>
        <PendingApprovalView />
      </Suspense>
    </div>
  );
}
