"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { ROLE_LABEL } from "@/lib/permissions";
import type { Location, Role } from "@/types/platform";

export interface BranchSwitchDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  targetRole: Role | null;
  branches: Location[];
  initialBranchId: string;
  isSubmitting?: boolean;
  onConfirm: (branchId: string) => void | Promise<void>;
}

export function BranchSwitchDialog({
  open,
  onOpenChange,
  targetRole,
  branches,
  initialBranchId,
  isSubmitting = false,
  onConfirm,
}: BranchSwitchDialogProps) {
  const [draftBranchId, setDraftBranchId] = useState<string | null>(null);

  const selectedBranchId =
    draftBranchId && branches.some((b) => b.id === draftBranchId)
      ? draftBranchId
      : initialBranchId;

  const roleLabel = targetRole ? ROLE_LABEL[targetRole] : "staff";

  function handleOpenChange(nextOpen: boolean) {
    if (!nextOpen) {
      setDraftBranchId(null);
    }
    onOpenChange(nextOpen);
  }

  return (
    <Dialog
      open={open}
      onOpenChange={handleOpenChange}
      title="Which branch are you working in?"
      description={`Choose the branch for your ${roleLabel} tasks. You can change it later from the header.`}
    >
      <div className="mt-4 space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="work-as-branch">Branch</Label>
          <Select
            id="work-as-branch"
            aria-label="Choose branch"
            value={selectedBranchId}
            onValueChange={setDraftBranchId}
            options={branches.map((branch) => ({
              value: branch.id,
              label: branch.name,
            }))}
          />
        </div>

        <div className="flex flex-wrap justify-end gap-2 pt-2">
          <Button
            type="button"
            variant="outline"
            disabled={isSubmitting}
            onClick={() => handleOpenChange(false)}
          >
            Cancel
          </Button>
          <Button
            type="button"
            disabled={isSubmitting || !selectedBranchId}
            onClick={() => void onConfirm(selectedBranchId)}
          >
            {isSubmitting ? "Opening..." : "Continue"}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}

