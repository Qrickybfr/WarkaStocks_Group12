"use client";

import {
  ChevronDown,
  ShieldCheck,
  UserCheck,
  UserMinus,
  X,
} from "lucide-react";
import { useState } from "react";
import {
  STAFF_ROLE_META,
  type AssignableStaffRole,
  type StaffMember,
} from "@/components/settings/staff-data";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import type { Location } from "@/types/platform";

export function EditStaffModal({
  member,
  branches = [],
  isMultiBranch = false,
  onClose,
  onSaveRole,
  onSaveBranch,
  onRequestDeactivate,
  onReactivate,
}: {
  member: StaffMember;
  branches?: Location[];
  isMultiBranch?: boolean;
  onClose: () => void;
  onSaveRole: (id: string, nextRole: AssignableStaffRole) => void;
  onSaveBranch?: (id: string, nextLocationId: string) => void;
  onRequestDeactivate: (member: StaffMember) => void;
  onReactivate: (member: StaffMember) => void;
}) {
  const isOwner = member.role === "BUSINESS_ADMIN";
  const [selectedRole, setSelectedRole] = useState<AssignableStaffRole>(
    member.role === "BUSINESS_ADMIN" ? "STOREKEEPER" : member.role,
  );
  const [selectedBranchId, setSelectedBranchId] = useState<string>(
    member.locationId ?? branches[0]?.id ?? "",
  );

  function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!isOwner && selectedRole !== member.role) {
      onSaveRole(member.id, selectedRole);
    }
    if (
      !isOwner &&
      isMultiBranch &&
      selectedBranchId &&
      selectedBranchId !== member.locationId
    ) {
      onSaveBranch?.(member.id, selectedBranchId);
    }
    onClose();
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-staff-title"
    >
      <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl border border-[#eaecf0] bg-card p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-3 border-b border-[#f2f4f7] pb-4">
          <div>
            <h2
              id="edit-staff-title"
              className="text-base font-bold text-[#101828]"
            >
              Manage Staff Member
            </h2>
            <p className="mt-0.5 text-xs text-[#667085]">
              {member.fullName} &bull; {member.email}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="flex size-8 cursor-pointer items-center justify-center rounded-lg text-[#667085] hover:bg-muted"
          >
            <X className="size-4" />
          </button>
        </div>

        <form onSubmit={handleSave} className="mt-5 space-y-4">
          <div className="flex items-center justify-between rounded-xl border border-[#eaecf0] bg-[#f8f9fc] px-3.5 py-2.5 text-xs">
            <span className="font-medium text-[#667085]">Account Status</span>
            <span
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold",
                member.isActive
                  ? "bg-success-soft text-success"
                  : "bg-muted text-muted-foreground",
              )}
            >
              <span
                className={cn(
                  "size-1.5 rounded-full",
                  member.isActive ? "bg-success" : "bg-muted-foreground",
                )}
              />
              {member.isActive ? "Active" : "Inactive"}
            </span>
          </div>

          {isOwner ? (
            <div className="flex items-start gap-2 rounded-xl border border-primary/20 bg-secondary/45 px-3.5 py-3 text-xs text-secondary-foreground">
              <ShieldCheck className="mt-0.5 size-4 shrink-0 text-primary" />
              <p>
                The primary <strong>Owner</strong> account cannot be demoted or
                deactivated from Staff &amp; Access.
              </p>
            </div>
          ) : (
            <div>
              <Label htmlFor="edit-staff-role">Access Role</Label>
              <div className="relative mt-1.5">
                <select
                  id="edit-staff-role"
                  value={selectedRole}
                  onChange={(e) =>
                    setSelectedRole(e.target.value as AssignableStaffRole)
                  }
                  className="h-10 w-full cursor-pointer appearance-none rounded-lg border border-input bg-[#f9fafb] pl-3.5 pr-9 text-sm text-foreground outline-none focus:border-primary focus:bg-card focus:ring-2 focus:ring-ring/20"
                >
                  <option value="STOREKEEPER">Storekeeper</option>
                  <option value="SALES_REP">Sales Representative</option>
                </select>
                <ChevronDown
                  className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-[#667085]"
                  aria-hidden="true"
                />
              </div>
              <p className="mt-2 text-xs text-[#667085]">
                {STAFF_ROLE_META[selectedRole].description}
              </p>

              {isMultiBranch && (
                <div className="mt-4">
                  <Label htmlFor="edit-staff-branch">Branch</Label>
                  <div className="relative mt-1.5">
                    <select
                      id="edit-staff-branch"
                      value={selectedBranchId}
                      onChange={(e) => setSelectedBranchId(e.target.value)}
                      className="h-10 w-full cursor-pointer appearance-none rounded-lg border border-input bg-[#f9fafb] pl-3.5 pr-9 text-sm text-foreground outline-none focus:border-primary focus:bg-card focus:ring-2 focus:ring-ring/20"
                    >
                      {branches.map((branch) => (
                        <option key={branch.id} value={branch.id}>
                          {branch.name}
                        </option>
                      ))}
                    </select>
                    <ChevronDown
                      className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-[#667085]"
                      aria-hidden="true"
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#f2f4f7] pt-4">
            {!isOwner ? (
              member.isActive ? (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    onClose();
                    onRequestDeactivate(member);
                  }}
                  className="h-10 gap-1.5 border-danger/30 px-3 text-xs font-semibold text-danger hover:bg-danger-soft"
                >
                  <UserMinus className="size-3.5" />
                  <span>Deactivate</span>
                </Button>
              ) : (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    onReactivate(member);
                    onClose();
                  }}
                  className="h-10 gap-1.5 border-primary/30 px-3 text-xs font-semibold text-primary hover:bg-secondary"
                >
                  <UserCheck className="size-3.5" />
                  <span>Reactivate</span>
                </Button>
              )
            ) : (
              <span />
            )}

            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="ghost"
                onClick={onClose}
                className="h-10 text-xs"
              >
                Cancel
              </Button>
              {!isOwner && (
                <Button
                  type="submit"
                  className="h-10 bg-[#0d3b29] px-4 text-xs font-semibold hover:bg-primary"
                >
                  Save Changes
                </Button>
              )}
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
