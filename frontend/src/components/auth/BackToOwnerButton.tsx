"use client";

import { useQueryClient } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { switchActiveRole } from "@/components/auth/auth-api";
import { ROLE_HOME } from "@/lib/permissions";
import type { Role } from "@/types/platform";

export function BackToOwnerButton({
  targetRole = "BUSINESS_ADMIN",
  label = "Back to Business Owner",
}: {
  targetRole?: Role;
  label?: string;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [switching, setSwitching] = useState(false);

  async function handleSwitch() {
    setSwitching(true);
    try {
      await switchActiveRole(
        targetRole,
        targetRole === "BUSINESS_ADMIN" ? null : undefined,
      );
      queryClient.clear();
      router.push(ROLE_HOME[targetRole]);
      router.refresh();
    } finally {
      setSwitching(false);
    }
  }

  return (
    <button
      type="button"
      disabled={switching}
      onClick={() => void handleSwitch()}
      className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-lg border border-border bg-card px-5 text-sm font-medium text-foreground transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
    >
      <ArrowLeft className="size-4" aria-hidden="true" />
      <span>{switching ? "Switching..." : label}</span>
    </button>
  );
}
