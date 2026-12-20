"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import {
  STAFF_ROLE_META,
  type AssignableStaffRole,
} from "@/components/settings/staff-data";
import { TemporaryPasswordPanel } from "@/components/settings/TemporaryPasswordPanel";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { getErrorMessage } from "@/lib/errors";
import type { CreateStaffResponse } from "@/lib/hooks/platform/use-settings";
import {
  addStaffSchema,
  type AddStaffFormValues,
} from "@/lib/validations/staff";
import type { Location } from "@/types/platform";

export function AddStaffModal({
  open = true,
  branches = [],
  defaultBranchId = null,
  isMultiBranch = false,
  onClose,
  onAddMember,
}: {
  open?: boolean;
  existingEmails?: string[];
  branches?: Location[];
  defaultBranchId?: string | null;
  isMultiBranch?: boolean;
  onClose: () => void;
  onAddMember: (values: AddStaffFormValues) => Promise<CreateStaffResponse>;
}) {
  const [formError, setFormError] = useState<string | null>(null);
  const [createdResult, setCreatedResult] =
    useState<CreateStaffResponse | null>(null);
  const [hasCopied, setHasCopied] = useState(false);

  const {
    register,
    control,
    setValue,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<AddStaffFormValues>({
    resolver: zodResolver(addStaffSchema),
    defaultValues: {
      fullName: "",
      email: "",
      role: "STOREKEEPER",
      locationId: defaultBranchId ?? branches[0]?.id ?? "",
    },
  });

  const selectedRole = (useWatch({ control, name: "role" }) ??
    "STOREKEEPER") as AssignableStaffRole;
  const selectedLocationId = useWatch({ control, name: "locationId" }) ?? "";

  function handleExplicitClose() {
    setCreatedResult(null);
    setHasCopied(false);
    setFormError(null);
    reset();
    onClose();
  }

  function handleDialogOpenChange(nextOpen: boolean) {
    if (!nextOpen) {
      if (createdResult && !hasCopied) {
        return;
      }
      handleExplicitClose();
    }
  }

  async function onSubmit(values: AddStaffFormValues) {
    if (isMultiBranch && !values.locationId) {
      setFormError("Please select a branch for this staff member.");
      return;
    }
    setFormError(null);
    try {
      const result = await onAddMember({
        ...values,
        locationId: isMultiBranch
          ? values.locationId
          : (defaultBranchId ?? branches[0]?.id ?? undefined),
      });
      setCreatedResult(result);
    } catch (err) {
      setFormError(getErrorMessage(err));
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={handleDialogOpenChange}
      title={createdResult ? "Staff account created" : "Add staff member"}
      description={
        createdResult
          ? "Share this temporary password with the employee."
          : "Enter the employee details and choose their workspace role."
      }
    >
      {createdResult ? (
        <TemporaryPasswordPanel
          employeeName={createdResult.user.name}
          employeeEmail={createdResult.user.email}
          temporaryPassword={createdResult.temporaryPassword}
          onCopy={() => setHasCopied(true)}
          onClose={handleExplicitClose}
        />
      ) : (
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          {formError && (
            <div
              role="alert"
              className="rounded-lg border border-danger/30 bg-danger-soft px-3.5 py-2.5 text-xs font-medium text-danger"
            >
              {formError}
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="staff-full-name">Full name</Label>
            <Input
              id="staff-full-name"
              placeholder="e.g. Abebe Tesfaye"
              className="min-h-11"
              {...register("fullName")}
            />
            {errors.fullName && (
              <p className="text-xs text-danger">{errors.fullName.message}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="staff-email">Email</Label>
            <Input
              id="staff-email"
              type="email"
              placeholder="name@company.com"
              className="min-h-11"
              {...register("email")}
            />
            {errors.email && (
              <p className="text-xs text-danger">{errors.email.message}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="staff-role">Role</Label>
            <Select
              id="staff-role"
              value={selectedRole}
              onValueChange={(value) =>
                setValue("role", value as AssignableStaffRole, {
                  shouldDirty: true,
                  shouldValidate: true,
                })
              }
            >
              <option value="STOREKEEPER">Storekeeper</option>
              <option value="SALES_REP">Sales Representative</option>
            </Select>
            <p className="text-xs text-muted-foreground">
              {STAFF_ROLE_META[selectedRole].description}
            </p>
            {errors.role && (
              <p className="text-xs text-danger">{errors.role.message}</p>
            )}
          </div>

          {isMultiBranch && (
            <div className="space-y-1.5">
              <Label htmlFor="staff-branch">Branch</Label>
              <Select
                id="staff-branch"
                value={selectedLocationId}
                onValueChange={(value) =>
                  setValue("locationId", value, {
                    shouldDirty: true,
                    shouldValidate: true,
                  })
                }
              >
                {branches.map((branch) => (
                  <option key={branch.id} value={branch.id}>
                    {branch.name}
                  </option>
                ))}
              </Select>
            </div>
          )}

          <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
            <Button
              type="button"
              variant="outline"
              onClick={handleExplicitClose}
              disabled={isSubmitting}
              className="min-h-11"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={isSubmitting}
              className="min-h-11 sm:min-w-28"
            >
              {isSubmitting ? "Saving..." : "Done"}
            </Button>
          </div>
        </form>
      )}
    </Dialog>
  );
}
