"use client";

import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  KeyRound,
  Search,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { Select } from "@/components/ui/select";
import { formatDate } from "@/lib/formatters";
import { formatRolesLabel, getUserRoles } from "@/lib/permissions";
import { useState } from "react";
import { AddStaffModal } from "@/components/settings/AddStaffModal";
import { DeactivateStaffModal } from "@/components/settings/DeactivateStaffModal";
import { EditStaffModal } from "@/components/settings/EditStaffModal";
import { StaffResetPasswordModal } from "@/components/settings/StaffResetPasswordModal";
import {
  StaffErrorState,
  StaffSkeleton,
} from "@/components/settings/StaffManagementStates";
import { StaffStats } from "@/components/settings/StaffStats";
import {
  STAFF_ROLE_META,
  type AssignableStaffRole,
  type StaffAccountRole,
  type StaffMember,
} from "@/components/settings/staff-data";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { getErrorMessage } from "@/lib/errors";
import { useBranches } from "@/lib/hooks/platform/use-branches";
import {
  useCreateStaffUser,
  useStaffUsers,
  useUpdateStaffUser,
} from "@/lib/hooks/platform/use-settings";
import type { AddStaffFormValues } from "@/lib/validations/staff";
import { cn } from "@/lib/utils";

type StaffFilter =
  | "ALL"
  | "BUSINESS_ADMIN"
  | "STOREKEEPER"
  | "SALES_REP"
  | "ACTIVE"
  | "INACTIVE";

function getInitials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .map((part) => part[0] ?? "")
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

export function StaffManagement() {
  const { branches, mode, defaultBranchId } = useBranches();
  const isMultiBranch = mode === "multi";
  const staffQuery = useStaffUsers();
  const createStaffUser = useCreateStaffUser();
  const updateStaffUser = useUpdateStaffUser();

  const branchNameById = new Map(branches.map((b) => [b.id, b.name]));

  const members: StaffMember[] = (staffQuery.data ?? []).map((u) => {
    const rawRoles = getUserRoles(u).filter(
      (r): r is StaffAccountRole =>
        r === "BUSINESS_ADMIN" || r === "STOREKEEPER" || r === "SALES_REP",
    );
    const roles: StaffAccountRole[] =
      rawRoles.length > 0 ? rawRoles : ["BUSINESS_ADMIN"];
    const role: StaffAccountRole = roles[0];
    return {
      id: u.id,
      businessId: u.businessId ?? "",
      locationId: u.locationId ?? null,
      fullName: u.name,
      jobTitle:
        role === "BUSINESS_ADMIN"
          ? "Business Owner"
          : formatRolesLabel(roles),
      email: u.email,
      role,
      roles,
      isActive: u.isActive,
      location: u.locationId ? (branchNameById.get(u.locationId) ?? "") : "",
      createdAt: u.createdAt,
    };
  });
  const isLoading = staffQuery.isLoading;
  const errorMessage = staffQuery.isError
    ? getErrorMessage(staffQuery.error)
    : null;
  const [searchQuery, setSearchQuery] = useState("");
  const [filterBy, setFilterBy] = useState<StaffFilter>("ALL");
  const [showAddModal, setShowAddModal] = useState(false);
  const [memberToEdit, setMemberToEdit] = useState<StaffMember | null>(null);
  const [memberToResetPassword, setMemberToResetPassword] =
    useState<StaffMember | null>(null);
  const [memberToDeactivate, setMemberToDeactivate] =
    useState<StaffMember | null>(null);
  const [feedback, setFeedback] = useState<{
    tone: "success" | "error";
    message: string;
  } | null>(null);

  function handleRetry() {
    void staffQuery.refetch();
  }

  async function handleAddMember(values: AddStaffFormValues) {
    const result = await createStaffUser.mutateAsync({
      name: values.fullName.trim(),
      email: values.email.trim().toLowerCase(),
      roles: values.roles,
      locationId: values.locationId ?? defaultBranchId,
    });
    setFeedback({
      tone: "success",
      message: `${result.user.name} has been added as ${formatRolesLabel(values.roles)}.`,
    });
    return result;
  }

  async function handleBranchChange(id: string, nextLocationId: string) {
    const target = members.find((m) => m.id === id);
    if (!target || target.role === "BUSINESS_ADMIN") return;
    try {
      await updateStaffUser.mutateAsync({
        id,
        input: { locationId: nextLocationId },
      });
      setFeedback({
        tone: "success",
        message: `Updated ${target.fullName}'s branch to ${branchNameById.get(nextLocationId) ?? "selected branch"}.`,
      });
    } catch (err) {
      setFeedback({
        tone: "error",
        message: getErrorMessage(err),
      });
    }
  }

  async function handleRolesChange(id: string, nextRoles: AssignableStaffRole[]) {
    const target = members.find((m) => m.id === id);
    if (!target || target.role === "BUSINESS_ADMIN") return;

    try {
      await updateStaffUser.mutateAsync({
        id,
        input: { roles: nextRoles },
      });
      setFeedback({
        tone: "success",
        message: `Updated ${target.fullName}'s roles to ${formatRolesLabel(nextRoles)}.`,
      });
    } catch (err) {
      setFeedback({
        tone: "error",
        message: getErrorMessage(err),
      });
    }
  }

  async function handleConfirmDeactivate() {
    if (!memberToDeactivate) return;
    const target = memberToDeactivate;
    try {
      await updateStaffUser.mutateAsync({
        id: target.id,
        input: { isActive: false },
      });
      setMemberToDeactivate(null);
      setFeedback({
        tone: "success",
        message: `${target.fullName}'s account has been deactivated.`,
      });
    } catch (err) {
      setFeedback({
        tone: "error",
        message: getErrorMessage(err),
      });
    }
  }

  async function handleReactivate(member: StaffMember) {
    try {
      await updateStaffUser.mutateAsync({
        id: member.id,
        input: { isActive: true },
      });
      setFeedback({
        tone: "success",
        message: `${member.fullName}'s account has been reactivated.`,
      });
    } catch (err) {
      setFeedback({
        tone: "error",
        message: getErrorMessage(err),
      });
    }
  }

  if (isLoading) {
    return <StaffSkeleton />;
  }

  if (errorMessage) {
    return <StaffErrorState message={errorMessage} onRetry={handleRetry} />;
  }

  const activeCount = members.filter((m) => m.isActive).length;

  const filteredMembers = members.filter((member) => {
    const matchesFilter =
      filterBy === "ALL"
        ? true
        : filterBy === "ACTIVE"
          ? member.isActive
          : filterBy === "INACTIVE"
            ? !member.isActive
            : member.roles.includes(filterBy);

    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !q ||
      member.fullName.toLowerCase().includes(q) ||
      member.email.toLowerCase().includes(q) ||
      member.jobTitle.toLowerCase().includes(q);

    return matchesFilter && matchesSearch;
  });

  return (
    <div className="space-y-5">
      {feedback && (
        <div
          role="status"
          className={cn(
            "flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs font-medium",
            feedback.tone === "success"
              ? "border-success/25 bg-success-soft text-success"
              : "border-danger/25 bg-danger-soft text-danger",
          )}
        >
          <span className="flex items-center gap-2">
            <CheckCircle2 className="size-4 shrink-0" />
            <span>{feedback.message}</span>
          </span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="Dismiss message"
            className="cursor-pointer rounded p-1 hover:bg-black/5"
          >
            <X className="size-3.5" />
          </button>
        </div>
      )}

      {/* 4 Summary Cards */}
      <StaffStats totalCount={members.length} activeCount={activeCount} />

      {/* Staff & Team Members Card */}
      <section className="min-w-0 rounded-xl border border-[#eaecf0] bg-card shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 pt-5 pb-4 sm:px-6">
          <div>
            <h2 className="text-base font-bold text-[#101828]">
              Staff &amp; Team Members
            </h2>
            <p className="mt-0.5 text-xs text-[#667085]">
              Manage your business employees and role permissions.
            </p>
          </div>

          <Button
            type="button"
            onClick={() => setShowAddModal(true)}
            aria-label="Add Team Member"
            className="h-9 rounded-lg bg-[#0d3b29] px-4 text-xs font-semibold text-white hover:bg-primary"
          >
            <UserPlus className="size-3.5" />
            <span>Add Member</span>
          </Button>
        </div>

        {/* Search & Filter Row */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 pb-4 sm:px-6">
          <div className="relative w-full flex-1 sm:max-w-md">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-[#98a2b3]"
              aria-hidden="true"
            />
            <Input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search employee name or email..."
              aria-label="Search employee name or email"
              className="h-9 bg-[#f9fafb] pl-8 text-xs"
            />
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs text-[#667085]">Filter by:</span>
            <Select
              value={filterBy}
              onValueChange={(value) => setFilterBy(value as StaffFilter)}
              aria-label="Filter team members"
              className="h-9 w-44 bg-[#f9fafb] text-xs font-medium text-[#344054]"
            >
              <option value="ALL">All Roles</option>
              <option value="BUSINESS_ADMIN">Owner</option>
              <option value="STOREKEEPER">Storekeeper</option>
              <option value="SALES_REP">Sales Representative</option>
              <option value="ACTIVE">Active Only</option>
              <option value="INACTIVE">Inactive Only</option>
            </Select>
          </div>
        </div>

        {/* Table or Empty State */}
        {filteredMembers.length === 0 ? (
          <div className="flex flex-col items-center justify-center border-t border-[#f2f4f7] px-6 py-14 text-center">
            <div className="flex size-12 items-center justify-center rounded-full bg-muted text-muted-foreground">
              <Users className="size-5" />
            </div>
            <h3 className="mt-3 text-sm font-semibold text-[#101828]">
              {searchQuery || filterBy !== "ALL"
                ? "No team members found"
                : "No staff yet"}
            </h3>
            <p className="mt-1 max-w-sm text-xs text-[#667085]">
              {searchQuery || filterBy !== "ALL"
                ? "No staff accounts match your current search or filter."
                : "Working alone? Switch roles from the bottom of the left navigation bar to open the Storekeeper and Sales pages. Add staff when you hire people."}
            </p>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              {(searchQuery || filterBy !== "ALL") && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setSearchQuery("");
                    setFilterBy("ALL");
                  }}
                  className="min-h-11"
                >
                  Clear filters
                </Button>
              )}
              <Button
                type="button"
                onClick={() => setShowAddModal(true)}
                className="min-h-11"
              >
                <UserPlus className="size-4" />
                <span>Add staff</span>
              </Button>
            </div>
          </div>
        ) : (
          <>
            <div className="space-y-3 border-t border-[#f2f4f7] p-4 md:hidden">
              {filteredMembers.map((member) => (
                <div
                  key={member.id}
                  className="space-y-3 rounded-xl border border-border bg-card p-4"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-[#101828]">
                        {member.fullName}
                      </p>
                      <p className="truncate text-xs text-[#475467]">
                        {member.email}
                      </p>
                    </div>
                    <span
                      className={cn(
                        "inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold",
                        member.isActive
                          ? "bg-success-soft text-success"
                          : "bg-muted text-muted-foreground",
                      )}
                    >
                      <span
                        className={cn(
                          "size-1.5 rounded-full",
                          member.isActive
                            ? "bg-success"
                            : "bg-muted-foreground",
                        )}
                      />
                      {member.isActive ? "Active" : "Inactive"}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#667085]">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {member.roles.map((r) => (
                        <span
                          key={r}
                          className="inline-flex items-center rounded-md border border-[#e4e7ec] bg-[#f8f9fc] px-2.5 py-1 text-[11px] font-medium text-[#344054]"
                        >
                          {STAFF_ROLE_META[r].shortLabel}
                        </span>
                      ))}
                      {isMultiBranch && member.role !== "BUSINESS_ADMIN" && (
                        <span className="inline-flex items-center rounded-md border border-[#e4e7ec] bg-card px-2 py-1 text-[11px] text-[#475467]">
                          {member.location || "-"}
                        </span>
                      )}
                    </div>
                    <span>
                      Added:{" "}
                      {member.createdAt ? formatDate(member.createdAt) : "-"}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[#f2f4f7] pt-3">
                    {member.role !== "BUSINESS_ADMIN" && (
                      <>
                        <Button
                          type="button"
                          variant="outline"
                          disabled={!member.isActive}
                          onClick={() => setMemberToResetPassword(member)}
                          className="min-h-11 gap-1.5 rounded-lg border-primary/20 bg-secondary/40 text-xs font-medium text-primary hover:border-primary/40 hover:bg-secondary"
                        >
                          <KeyRound className="size-3.5" aria-hidden="true" />
                          <span>Reset password</span>
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          onClick={() => setMemberToEdit(member)}
                          className="min-h-11 text-xs font-semibold"
                        >
                          Edit
                        </Button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>

            <div className="hidden overflow-x-auto border-t border-[#f2f4f7] md:block">
              <table className="w-full min-w-[760px] border-collapse text-left">
                <thead>
                  <tr className="border-b border-[#f2f4f7] text-[10px] font-semibold uppercase tracking-wider text-[#98a2b3]">
                    <th className="px-5 py-3 sm:px-6">Employee</th>
                    <th className="px-4 py-3">Role</th>
                    {isMultiBranch && <th className="px-4 py-3">Branch</th>}
                    <th className="px-4 py-3">Email</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Date added</th>
                    <th className="px-5 py-3 text-right sm:px-6">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#f2f4f7] text-xs">
                  {filteredMembers.map((member) => (
                    <tr key={member.id} className="hover:bg-[#f9fafb]/70">
                      <td className="px-5 py-3.5 sm:px-6">
                        <div className="flex items-center gap-3">
                          <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[#0d3b29] text-[11px] font-bold text-white">
                            {getInitials(member.fullName)}
                          </span>
                          <div>
                            <p className="font-semibold text-[#101828]">
                              {member.fullName}
                            </p>
                            <p className="text-[11px] text-[#667085]">
                              {member.jobTitle}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="px-4 py-3.5">
                        <div className="flex flex-wrap gap-1.5">
                          {member.roles.map((r) => (
                            <span
                              key={r}
                              className="inline-flex items-center rounded-md border border-[#e4e7ec] bg-[#f8f9fc] px-2.5 py-1 text-[11px] font-medium text-[#344054]"
                            >
                              {STAFF_ROLE_META[r].shortLabel}
                            </span>
                          ))}
                        </div>
                      </td>

                      {isMultiBranch && (
                        <td className="px-4 py-3.5 text-[#475467]">
                          {member.role === "BUSINESS_ADMIN"
                            ? "All branches"
                            : member.location || "-"}
                        </td>
                      )}

                      <td className="px-4 py-3.5 text-[#475467]">
                        {member.email}
                      </td>

                      <td className="px-4 py-3.5">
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
                              member.isActive
                                ? "bg-success"
                                : "bg-muted-foreground",
                            )}
                          />
                          {member.isActive ? "Active" : "Inactive"}
                        </span>
                      </td>

                      <td className="px-4 py-3.5 text-[#475467]">
                        {member.createdAt ? formatDate(member.createdAt) : "-"}
                      </td>

                      <td className="px-5 py-3.5 text-right sm:px-6">
                        {member.role !== "BUSINESS_ADMIN" && (
                          <div className="inline-flex items-center justify-end gap-2">
                            <button
                              type="button"
                              disabled={!member.isActive}
                              onClick={() => setMemberToResetPassword(member)}
                              className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-primary/20 bg-secondary/45 px-3 py-1.5 text-xs font-medium text-primary shadow-2xs transition-colors hover:border-primary/40 hover:bg-secondary disabled:cursor-not-allowed disabled:opacity-50"
                            >
                              <KeyRound className="size-3.5" aria-hidden="true" />
                              <span>Reset password</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setMemberToEdit(member)}
                              className="min-h-9 cursor-pointer rounded-md px-2.5 py-1 text-xs font-semibold text-[#344054] transition-colors hover:bg-muted hover:text-[#101828]"
                            >
                              Edit
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#f2f4f7] px-5 py-3 text-[11px] text-[#667085] sm:px-6">
          <span>
            Showing{" "}
            {filteredMembers.length === 0
              ? "0"
              : `1\u2013${filteredMembers.length}`}{" "}
            of {members.length} team members
          </span>

          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled
              aria-label="Previous page"
              className="flex size-6 items-center justify-center rounded border border-[#eaecf0] text-[#98a2b3] disabled:opacity-50"
            >
              <ChevronLeft className="size-3.5" />
            </button>
            <span className="flex size-6 items-center justify-center rounded bg-[#0d3b29] text-[11px] font-semibold text-white">
              1
            </span>
            <button
              type="button"
              disabled
              aria-label="Next page"
              className="flex size-6 items-center justify-center rounded border border-[#eaecf0] text-[#98a2b3] disabled:opacity-50"
            >
              <ChevronRight className="size-3.5" />
            </button>
          </div>
        </div>
      </section>

      {showAddModal && (
        <AddStaffModal
          existingEmails={members.map((m) => m.email.toLowerCase())}
          branches={branches}
          defaultBranchId={defaultBranchId}
          isMultiBranch={isMultiBranch}
          onClose={() => setShowAddModal(false)}
          onAddMember={handleAddMember}
        />
      )}

      {memberToEdit && (
        <EditStaffModal
          member={memberToEdit}
          branches={branches}
          isMultiBranch={isMultiBranch}
          onClose={() => setMemberToEdit(null)}
          onSaveRoles={handleRolesChange}
          onSaveBranch={handleBranchChange}
          onRequestDeactivate={(target) => setMemberToDeactivate(target)}
          onReactivate={handleReactivate}
        />
      )}

      {memberToResetPassword && (
        <StaffResetPasswordModal
          member={memberToResetPassword}
          onClose={() => setMemberToResetPassword(null)}
          onResetComplete={(staffName) =>
            setFeedback({
              tone: "success",
              message: `New password generated for ${staffName}. Share it securely — it does not expire and stays active until reset again.`,
            })
          }
        />
      )}

      {memberToDeactivate && (
        <DeactivateStaffModal
          member={memberToDeactivate}
          onCancel={() => setMemberToDeactivate(null)}
          onConfirm={handleConfirmDeactivate}
        />
      )}
    </div>
  );
}
