"use client";

import { useQueryClient } from "@tanstack/react-query";
import { LogOut } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { logoutSession } from "@/components/auth/auth-api";
import { LogoutConfirmModal } from "@/components/layout/LogoutConfirmModal";
import type { Role } from "@/types/platform";

export function LogoutButton({
  role,
  onAfterClick,
}: {
  role: Role;
  onAfterClick?: () => void;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [confirmOpen, setConfirmOpen] = useState(false);

  async function performLogout() {
    await logoutSession();
    queryClient.clear();
    setConfirmOpen(false);
    onAfterClick?.();
    router.push("/select-role");
    router.refresh();
  }

  function handleClick() {
    // Special condition: Super Admin logs out immediately without confirmation popup
    if (role === "SUPER_ADMIN") {
      void performLogout();
      return;
    }
    setConfirmOpen(true);
  }

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className="flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-lg px-3 text-sm font-medium text-muted-foreground transition-colors hover:bg-danger-soft hover:text-danger"
      >
        <LogOut className="size-4 shrink-0" aria-hidden="true" />
        <span className="truncate">Sign out</span>
      </button>

      {confirmOpen && (
        <LogoutConfirmModal
          onCancel={() => setConfirmOpen(false)}
          onConfirm={() => void performLogout()}
        />
      )}
    </>
  );
}
