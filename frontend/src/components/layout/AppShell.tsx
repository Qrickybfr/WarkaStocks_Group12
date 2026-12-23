"use client";

import { useState } from "react";
import { OfflineTransactionGuard } from "@/components/feedback/OfflineTransactionGuard";
import {
  getActiveTempSession,
  syncRealSessionToTempBridge,
} from "@/lib/temp-store/session-store";
import type { BusinessStatus, Role } from "@/types/platform";
import { Header } from "./Header";
import { Sidebar } from "./Sidebar";

export function AppShell({
  role,
  realRole,
  realRoles,
  userName,
  businessName,
  businessId,
  businessStatus,
  locationId,
  children,
}: {
  role: Role;
  realRole?: Role;
  realRoles?: Role[];
  userName?: string | null;
  businessName?: string | null;
  businessId?: string | null;
  businessStatus?: BusinessStatus | null;
  locationId?: string | null;
  children: React.ReactNode;
}) {
  const [menuOpen, setMenuOpen] = useState(false);

  if (
    typeof window !== "undefined" &&
    process.env.NEXT_PUBLIC_API_URL?.trim() &&
    businessId &&
    !getActiveTempSession()
  ) {
    syncRealSessionToTempBridge({
      role,
      realRole: realRole ?? role,
      realRoles,
      userName: userName ?? undefined,
      locationId: locationId ?? null,
      business: {
        id: businessId,
        name: businessName ?? "",
        status: businessStatus ?? "ACTIVE",
      },
    });
  }

  return (
    <div className="min-h-screen bg-background">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 border-r border-border bg-card lg:block">
        <Sidebar
          role={role}
          realRole={realRole}
          realRoles={realRoles}
          userName={userName}
        />
      </aside>

      {menuOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <button
            type="button"
            aria-label="Close menu"
            className="absolute inset-0 bg-black/40"
            onClick={() => setMenuOpen(false)}
          />
          <aside className="absolute inset-y-0 left-0 w-64 max-w-[85vw] overflow-y-auto bg-card shadow-xl">
            <Sidebar
              role={role}
              realRole={realRole}
              realRoles={realRoles}
              userName={userName}
              onNavigate={() => setMenuOpen(false)}
            />
          </aside>
        </div>
      )}

      <div className="min-w-0 lg:pl-60">
        <Header
          role={role}
          realRole={realRole}
          realRoles={realRoles}
          businessName={businessName}
          onMenuClick={() => setMenuOpen(true)}
        />
        <main className="mx-auto w-full min-w-0 max-w-7xl p-3 sm:p-6">
          <OfflineTransactionGuard>{children}</OfflineTransactionGuard>
        </main>
      </div>
    </div>
  );
}
