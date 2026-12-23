"use client";

import { useQueryClient } from "@tanstack/react-query";
import { ArrowRight, Check, ChevronsUpDown, User } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import logo from "@/assets/Warks_stocks_logo.png";
import { switchActiveRole } from "@/components/auth/auth-api";
import { BranchSwitchDialog } from "@/components/auth/BranchSwitchDialog";
import { useBranches } from "@/lib/hooks/platform/use-branches";
import {
  ROLE_HOME,
  ROLE_LABEL,
  getNav,
  getUserRoles,
  hasBothStaffRoles,
} from "@/lib/permissions";
import { cn } from "@/lib/utils";
import type { Role } from "@/types/platform";
import { LogoutButton } from "./LogoutButton";
import { navIcons } from "./nav-icons";

const OWNER_ROLES: Role[] = ["BUSINESS_ADMIN", "STOREKEEPER", "SALES_REP"];
const LAST_BRANCH_STORAGE_KEY = "warka-last-owner-branch";

function readLastOwnerBranch(
  branches: { id: string }[],
): string | null {
  try {
    const saved = window.sessionStorage.getItem(LAST_BRANCH_STORAGE_KEY);
    if (saved && branches.some((b) => b.id === saved)) {
      return saved;
    }
  } catch {
    // Ignore storage unavailability
  }
  return null;
}

function saveLastOwnerBranch(branchId: string) {
  try {
    window.sessionStorage.setItem(LAST_BRANCH_STORAGE_KEY, branchId);
  } catch {
    // Ignore storage unavailability
  }
}

const emptySubscribe = () => () => {};

export function Sidebar({
  role,
  realRole,
  realRoles,
  userName,
  onNavigate,
}: {
  role: Role;
  realRole?: Role;
  realRoles?: Role[];
  userName?: string | null;
  onNavigate?: () => void;
}) {
  const effectiveRealRole = realRole ?? role;
  const effectiveRealRoles = getUserRoles({
    role: effectiveRealRole,
    roles: realRoles,
  });
  const isRealOwner = effectiveRealRole === "BUSINESS_ADMIN";
  const isOwnerWorkingAsStaff = isRealOwner && role !== "BUSINESS_ADMIN";
  const isDualStaff = hasBothStaffRoles(effectiveRealRole, effectiveRealRoles);
  const otherStaffRole: Role =
    role === "STOREKEEPER" ? "SALES_REP" : "STOREKEEPER";
  const goToOtherStaffLabel =
    otherStaffRole === "SALES_REP"
      ? "Go to Sales Representative's page"
      : "Go to Storekeeper's page";
  const displayName = userName?.trim() || ROLE_LABEL[role];
  const initials = displayName
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  const router = useRouter();
  const queryClient = useQueryClient();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { branches, mode, defaultBranchId, currentBranchId } = useBranches({
    enabled: role !== "SUPER_ADMIN",
  });

  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );
  const [roleMenuOpen, setRoleMenuOpen] = useState(false);
  const [branchDialogRole, setBranchDialogRole] = useState<Role | null>(null);
  const [switchingRole, setSwitchingRole] = useState(false);
  const roleMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!roleMenuOpen) return;
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setRoleMenuOpen(false);
      }
    }
    function handleClickOutside(e: MouseEvent) {
      if (
        roleMenuRef.current &&
        !roleMenuRef.current.contains(e.target as Node)
      ) {
        setRoleMenuOpen(false);
      }
    }
    document.addEventListener("keydown", handleKeyDown);
    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [roleMenuOpen]);

  async function performRoleSwitch(targetRole: Role, branchId?: string | null) {
    setSwitchingRole(true);
    setRoleMenuOpen(false);
    try {
      if (branchId) {
        saveLastOwnerBranch(branchId);
      }
      await switchActiveRole(targetRole, branchId);
      queryClient.clear();
      setBranchDialogRole(null);
      onNavigate?.();
      router.push(ROLE_HOME[targetRole]);
      router.refresh();
    } finally {
      setSwitchingRole(false);
    }
  }

  function handleSelectRole(targetRole: Role) {
    setRoleMenuOpen(false);
    if (targetRole === role || switchingRole) return;
    if (targetRole === "BUSINESS_ADMIN") {
      void performRoleSwitch("BUSINESS_ADMIN", null);
      return;
    }
    if (mode === "multi" && !currentBranchId) {
      setBranchDialogRole(targetRole);
      return;
    }
    void performRoleSwitch(targetRole, currentBranchId ?? defaultBranchId);
  }

  const effectiveMode = mounted ? mode : "single";
  const items = getNav(role).filter(
    (item) =>
      !(
        role !== "SUPER_ADMIN" &&
        effectiveMode === "single" &&
        item.href === "/stock/transfer"
      ),
  );
  const main = items.filter((i) => !i.bottom);
  const bottom = items.filter((i) => i.bottom);

  // the item with the longest matching path (and matching query if present) is the active one
  const active = items
    .filter((i) => {
      const [rawBase, rawQuery] = (i.match ?? i.href).split("?");
      const pathMatches =
        pathname === rawBase || pathname.startsWith(rawBase + "/");
      if (!pathMatches) return false;
      if (!rawQuery) return true;
      const expected = new URLSearchParams(rawQuery);
      for (const [key, val] of expected.entries()) {
        if (searchParams.get(key) !== val) return false;
      }
      return true;
    })
    .sort((a, b) => (b.match ?? b.href).length - (a.match ?? a.href).length)[0];

  function renderItem(item: (typeof items)[number]) {
    const Icon = navIcons[item.icon];
    const isActive = active?.href === item.href;
    return (
      <Link
        key={item.href}
        href={item.href}
        onClick={onNavigate}
        aria-current={isActive ? "page" : undefined}
        className={cn(
          "flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors",
          isActive
            ? "bg-primary text-primary-foreground"
            : "text-muted-foreground hover:bg-accent hover:text-accent-foreground",
        )}
      >
        <Icon className="size-4 shrink-0" />
        <span className="truncate">{item.label}</span>
      </Link>
    );
  }

  const initialBranchId =
    readLastOwnerBranch(branches) ?? defaultBranchId ?? branches[0]?.id ?? "";

  return (
    <div className="flex h-full flex-col overflow-y-auto px-3 py-4">
      <div className="mb-6 flex items-center gap-3 px-2">
        <div className="flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-lg">
          <Image
            src={logo}
            alt="Warka Stocks logo"
            width={44}
            height={44}
            className="h-full w-full scale-[1.85] object-contain"
            priority
          />
        </div>
        <div className="leading-tight">
          <p className="text-sm font-semibold">Warka Stocks</p>
          <p className="text-xs text-muted-foreground">
            {role === "SUPER_ADMIN" ? "Enterprise Admin" : "Inventory Platform"}
          </p>
        </div>
      </div>

      <nav className="flex flex-1 flex-col gap-1" aria-label="Main">
        {main.map(renderItem)}
      </nav>

      <div className="flex flex-col gap-1 border-t border-border pt-3">
        {bottom.map(renderItem)}
        <LogoutButton role={role} onAfterClick={onNavigate} />

        {isRealOwner ? (
          <div className="relative mt-2" ref={roleMenuRef}>
            {roleMenuOpen && (
              <div
                role="menu"
                aria-label="Switch active role"
                className="absolute inset-x-0 bottom-full z-30 mb-2 rounded-xl border border-border bg-card p-1.5 shadow-lg"
              >
                <p className="px-2.5 py-1.5 text-[11px] font-medium text-muted-foreground">
                  Work as
                </p>
                {OWNER_ROLES.map((optionRole) => {
                  const isCurrent = optionRole === role;
                  return (
                    <button
                      key={optionRole}
                      type="button"
                      role="menuitemradio"
                      aria-checked={isCurrent}
                      onClick={() => handleSelectRole(optionRole)}
                      className={cn(
                        "flex min-h-11 w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 text-left text-xs font-medium transition-colors",
                        isCurrent
                          ? "bg-primary/10 text-primary"
                          : "text-foreground hover:bg-accent",
                      )}
                    >
                      <span>{ROLE_LABEL[optionRole]}</span>
                      {isCurrent && (
                        <Check className="size-3.5 shrink-0" aria-hidden="true" />
                      )}
                    </button>
                  );
                })}
              </div>
            )}

            <button
              type="button"
              aria-haspopup="menu"
              aria-expanded={roleMenuOpen}
              aria-label={`Switch role, currently ${ROLE_LABEL[role]}`}
              disabled={switchingRole}
              onClick={() => setRoleMenuOpen((prev) => !prev)}
              className="flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-lg bg-muted px-3 py-2 text-left transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
            >
              <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
                <User className="size-4" aria-hidden="true" />
              </div>
              <div className="min-w-0 flex-1 leading-tight">
                <p className="truncate text-sm font-medium">{displayName}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {isOwnerWorkingAsStaff
                    ? `Owner working as ${ROLE_LABEL[role]}`
                    : ROLE_LABEL[role]}
                </p>
              </div>
              <ChevronsUpDown
                className="size-4 shrink-0 text-muted-foreground"
                aria-hidden="true"
              />
            </button>
          </div>
        ) : isDualStaff ? (
          <div className="mt-2 space-y-2.5">
            <button
              type="button"
              disabled={switchingRole}
              onClick={() => void performRoleSwitch(otherStaffRole)}
              className="group flex min-h-11 w-full cursor-pointer items-center justify-between gap-2.5 rounded-xl bg-secondary/75 px-3.5 py-2.5 text-left text-xs font-semibold text-primary transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
            >
              <span className="leading-snug">{goToOtherStaffLabel}</span>
              <ArrowRight
                className="size-4 shrink-0 transition-transform group-hover:translate-x-0.5"
                aria-hidden="true"
              />
            </button>

            <div className="flex items-center gap-3 rounded-lg bg-muted px-3 py-2">
              <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">
                {initials}
              </div>
              <div className="min-w-0 leading-tight">
                <p className="truncate text-sm font-medium">{displayName}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {ROLE_LABEL[role]}
                </p>
              </div>
            </div>
          </div>
        ) : (
          <div className="mt-2 flex items-center gap-3 rounded-lg bg-muted px-3 py-2">
            <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">
              {initials}
            </div>
            <div className="min-w-0 leading-tight">
              <p className="truncate text-sm font-medium">{displayName}</p>
              <p className="truncate text-xs text-muted-foreground">
                {userName?.trim() ? ROLE_LABEL[role] : "Signed in"}
              </p>
            </div>
          </div>
        )}
      </div>

      <BranchSwitchDialog
        open={branchDialogRole !== null}
        onOpenChange={(open) => {
          if (!open) setBranchDialogRole(null);
        }}
        targetRole={branchDialogRole}
        branches={branches}
        initialBranchId={initialBranchId}
        isSubmitting={switchingRole}
        onConfirm={(branchId) => {
          if (branchDialogRole) {
            return performRoleSwitch(branchDialogRole, branchId);
          }
        }}
      />
    </div>
  );
}
