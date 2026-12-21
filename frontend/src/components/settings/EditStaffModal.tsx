"use client";

import {
  ShieldCheck,
  UserCheck,
  UserMinus,
  X,
} from "lucide-react";
import { useState } from "react";
import {
  choiceToRoles,
  rolesToChoice,
  STAFF_ROLE_META,
  type AssignableStaffRole,
  type StaffMember,
  type StaffRoleChoice,
} from "@/components/settings/staff-data";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import type { Location } from "@/types/platform";

const ROLE_CHOICES: { value: StaffRoleChoice; label: string }[] = [
  { value: "STOREKEEPER", label: "Storekeeper" },
  { value: "SALES_REP", label: "Sales Representative" },
  { value: "BOTH", label: "Both" },
];

export function EditStaffModal({
  member,
  branches = [],
  isMultiBranch = false,
  onClose,
  onSaveRoles,
  onSaveBranch,
  onRequestDeactivate,
  onReactivate,
}: {
  member: StaffMember;
  branches?: Location[];
  isMultiBranch?: boolean;
  onClose: () => void;
  onSaveRoles: (id: string, nextRoles: AssignableStaffRole[]) => void;
  onSaveBranch?: (id: string, nextLocationId: string) => void;
  onRequestDeactivate: (member: StaffMember) => void;
  onReactivate: (member: StaffMember) => void;
}) {
  const isOwner = member.role === "BUSINESS_ADMIN";
  const initialChoice = rolesToChoice(member.roles) ?? "STOREKEEPER";
  const [selectedChoice, setSelectedChoice] =
    useState<StaffRoleChoice>(initialChoice);
  const [selectedBranchId, setSelectedBranchId] = useState<string>(
    member.locationId ?? branches[0]?.id ?? "",
  );

  function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!isOwner && selectedChoice !== initialChoice) {
      onSaveRoles(member.id, choiceToRoles(selectedChoice));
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
              <Label id="edit-staff-roles-label">Roles</Label>
              <div
                role="radiogroup"
                aria-labelledby="edit-staff-roles-label"
                className="mt-1.5 grid grid-cols-1 gap-2 sm:grid-cols-3"
              >
                {ROLE_CHOICES.map((choice) => {
                  const active = selectedChoice === choice.value;
                  return (
                    <button
                      key={choice.value}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => setSelectedChoice(choice.value)}
                      className={cn(
                        "min-h-11 cursor-pointer rounded-lg border px-3 py-2 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                        active
                          ? "border-primary bg-primary/10 text-primary"
                          : "border-border bg-card text-foreground hover:bg-accent",
                      )}
                    >
                      {choice.label}
                    </button>
                  );
                })}
              </div>
              <p className="mt-2 text-xs text-[#667085]">
                {selectedChoice === "BOTH"
                  ? "Can switch between Storekeeper and Sales Representative pages using one account."
                  : STAFF_ROLE_META[selectedChoice].description}
              </p>

              {isMultiBranch && (
                <div className="mt-4">
                  <Label htmlFor="edit-staff-branch">Branch</Label>
                  <div className="mt-1.5">
                    <Select
                      id="edit-staff-branch"
                      value={selectedBranchId}
                      onValueChange={setSelectedBranchId}
                      className="h-10 bg-[#f9fafb]"
                    >
                      {branches.map((branch) => (
                        <option key={branch.id} value={branch.id}>
                          {branch.name}
                        </option>
                      ))}
                    </Select>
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
