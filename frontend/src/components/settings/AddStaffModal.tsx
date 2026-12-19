"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import {
  Building2,
  ChevronDown,
  Info,
  Mail,
  Phone,
  ShieldCheck,
  User,
  UserPlus,
  X,
} from "lucide-react";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import {
  ASSIGNABLE_LOCATIONS,
  STAFF_ROLE_META,
  type AssignableStaffRole,
} from "@/components/settings/staff-data";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  addStaffSchema,
  type AddStaffFormValues,
} from "@/lib/validations/staff";

export function AddStaffModal({
  existingEmails,
  onClose,
  onAddMember,
}: {
  existingEmails: string[];
  onClose: () => void;
  onAddMember: (values: AddStaffFormValues) => void;
}) {
  const [formError, setFormError] = useState<string | null>(null);

  const {
    register,
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<AddStaffFormValues>({
    resolver: zodResolver(addStaffSchema),
    defaultValues: {
      fullName: "",
      email: "",
      phone: "",
      role: "STOREKEEPER",
      location: ASSIGNABLE_LOCATIONS[0],
    },
  });

  const selectedRole = (useWatch({ control, name: "role" }) ??
    "STOREKEEPER") as AssignableStaffRole;

  function onSubmit(values: AddStaffFormValues) {
    const normalizedEmail = values.email.trim().toLowerCase();
    if (existingEmails.includes(normalizedEmail)) {
      setFormError(
        `A team member with email "${values.email.trim()}" already exists in this workspace.`,
      );
      return;
    }

    setFormError(null);
    onAddMember(values);
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-staff-title"
    >
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-[#eaecf0] bg-card p-5 shadow-2xl sm:p-7">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2
              id="add-staff-title"
              className="text-base font-bold tracking-tight text-[#101828]"
            >
              Add Staff Member
            </h2>
            <p className="mt-0.5 text-xs text-[#667085]">
              Invite a new team member and configure their workspace access
              role.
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

        <form
          onSubmit={handleSubmit(onSubmit)}
          noValidate
          className="mt-5 space-y-4"
        >
          {formError && (
            <div
              role="alert"
              className="rounded-lg border border-danger/25 bg-danger-soft px-3.5 py-2.5 text-xs font-medium text-danger"
            >
              {formError}
            </div>
          )}

          <div>
            <Label htmlFor="staff-fullName">
              Full Name <span className="text-destructive">*</span>
            </Label>
            <div className="relative mt-1.5">
              <User
                className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-[#98a2b3]"
                aria-hidden="true"
              />
              <Input
                id="staff-fullName"
                type="text"
                placeholder="Abebe Tadesse"
                aria-invalid={!!errors.fullName}
                className="h-10 bg-[#f9fafb] pl-10"
                {...register("fullName")}
              />
            </div>
            {errors.fullName && (
              <p className="mt-1 text-xs text-destructive">
                {errors.fullName.message}
              </p>
            )}
          </div>

          <div className="grid gap-3.5 sm:grid-cols-2">
            <div>
              <Label htmlFor="staff-email">
                Email Address <span className="text-destructive">*</span>
              </Label>
              <div className="relative mt-1.5">
                <Mail
                  className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-[#98a2b3]"
                  aria-hidden="true"
                />
                <Input
                  id="staff-email"
                  type="email"
                  placeholder="abebe.t@addistrading.et"
                  aria-invalid={!!errors.email}
                  className="h-10 bg-[#f9fafb] pl-10"
                  {...register("email")}
                />
              </div>
              {errors.email && (
                <p className="mt-1 text-xs text-destructive">
                  {errors.email.message}
                </p>
              )}
            </div>

            <div>
              <Label htmlFor="staff-phone">Phone Number</Label>
              <div className="relative mt-1.5">
                <Phone
                  className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-[#98a2b3]"
                  aria-hidden="true"
                />
                <Input
                  id="staff-phone"
                  type="tel"
                  placeholder="+251 91 245 6600"
                  className="h-10 bg-[#f9fafb] pl-10"
                  {...register("phone")}
                />
              </div>
            </div>
          </div>

          <div>
            <Label htmlFor="staff-role">
              Access Role <span className="text-destructive">*</span>
            </Label>
            <div className="relative mt-1.5">
              <select
                id="staff-role"
                aria-invalid={!!errors.role}
                className="h-10 w-full cursor-pointer appearance-none rounded-lg border border-input bg-[#f9fafb] pl-3.5 pr-9 text-sm text-foreground outline-none transition-colors focus:border-primary focus:bg-card focus:ring-2 focus:ring-ring/20"
                {...register("role")}
              >
                <option value="STOREKEEPER">Storekeeper</option>
                <option value="SALES_REP">Sales Representative</option>
              </select>
              <ChevronDown
                className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-[#667085]"
                aria-hidden="true"
              />
            </div>
            {errors.role && (
              <p className="mt-1 text-xs text-destructive">
                {errors.role.message}
              </p>
            )}

            <div className="mt-2.5 flex items-start gap-2 rounded-lg border border-[#eaecf0] bg-[#f8f9fc] px-3.5 py-2.5 text-xs text-[#475467]">
              <ShieldCheck
                className="mt-0.5 size-4 shrink-0 text-primary"
                aria-hidden="true"
              />
              <p>
                <strong className="text-[#101828]">
                  {STAFF_ROLE_META[selectedRole].label}:
                </strong>{" "}
                {STAFF_ROLE_META[selectedRole].description}
              </p>
            </div>
          </div>

          <div>
            <Label htmlFor="staff-location">Assigned Depot / Branch</Label>
            <div className="relative mt-1.5">
              <select
                id="staff-location"
                className="h-10 w-full cursor-pointer appearance-none rounded-lg border border-input bg-[#f9fafb] pl-3.5 pr-9 text-sm text-foreground outline-none transition-colors focus:border-primary focus:bg-card focus:ring-2 focus:ring-ring/20"
                {...register("location")}
              >
                {ASSIGNABLE_LOCATIONS.map((loc) => (
                  <option key={loc} value={loc}>
                    {loc}
                  </option>
                ))}
              </select>
              <Building2
                className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-[#98a2b3]"
                aria-hidden="true"
              />
            </div>
          </div>

          <div className="flex items-start gap-2 rounded-lg border border-[#cde7d8] bg-[#eef7f2] px-3.5 py-2.5 text-xs text-[#0d3b29]">
            <Info
              className="mt-0.5 size-4 shrink-0 text-primary"
              aria-hidden="true"
            />
            <p>
              A new workspace profile with login instructions will be sent to
              the employee&apos;s inbox.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
            <Button
              type="button"
              variant="ghost"
              onClick={onClose}
              className="h-10 px-4 text-xs font-medium text-[#475467]"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={isSubmitting}
              className="h-10 bg-[#0d3b29] px-4 text-xs font-semibold hover:bg-primary"
            >
              <UserPlus className="size-3.5" />
              <span>Add Staff Member</span>
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
