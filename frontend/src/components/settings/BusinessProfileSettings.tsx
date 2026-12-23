"use client";

import { Building2, CheckCircle2, MapPin, Phone, X } from "lucide-react";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useSettingsDirty } from "@/components/settings/SettingsDirtyContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { getErrorMessage } from "@/lib/errors";
import {
  useBusinessProfile,
  useUpdateBusinessProfile,
} from "@/lib/hooks/platform/use-settings";

export function BusinessProfileSettings() {
  const router = useRouter();
  const profileQuery = useBusinessProfile();
  const updateProfile = useUpdateBusinessProfile();
  const { setCardDirty } = useSettingsDirty();

  const [draftName, setDraftName] = useState<string | null>(null);
  const [draftPhone, setDraftPhone] = useState<string | null>(null);
  const [draftAddress, setDraftAddress] = useState<string | null>(null);
  const [notice, setNotice] = useState<{
    tone: "success" | "error";
    message: string;
  } | null>(null);

  const serverData = profileQuery.data;
  const name = draftName ?? serverData?.name ?? "";
  const phone = draftPhone ?? serverData?.phone ?? "";
  const address = draftAddress ?? serverData?.address ?? "";

  const isDirty = Boolean(
    serverData &&
      (name !== serverData.name ||
        phone !== serverData.phone ||
        address !== serverData.address),
  );

  useEffect(() => {
    setCardDirty("business-profile", isDirty);
    return () => setCardDirty("business-profile", false);
  }, [isDirty, setCardDirty]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setNotice(null);
    if (!name.trim()) {
      setNotice({ tone: "error", message: "Business name is required." });
      return;
    }

    try {
      await updateProfile.mutateAsync({
        name: name.trim(),
        phone: phone.trim(),
        address: address.trim(),
      });
      setDraftName(null);
      setDraftPhone(null);
      setDraftAddress(null);
      setNotice({ tone: "success", message: "Business profile saved." });
      router.refresh();
    } catch (err) {
      setNotice({
        tone: "error",
        message:
          err instanceof Error && err.message
            ? err.message
            : getErrorMessage(err),
      });
    }
  }

  if (profileQuery.isLoading) {
    return <div className="h-56 animate-pulse rounded-xl bg-muted" />;
  }

  return (
    <section className="rounded-xl border border-[#eaecf0] bg-card p-5 shadow-2xs sm:p-6">
      <div>
        <h2 className="text-base font-bold text-[#101828]">Business profile</h2>
        <p className="mt-1 text-xs text-[#667085]">
          Your business contact details shown across the workspace.
        </p>
      </div>

      {notice && (
        <div
          role="status"
          className={`mt-4 flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs font-medium ${
            notice.tone === "success"
              ? "border-success/25 bg-success-soft text-success"
              : "border-danger/25 bg-danger-soft text-danger"
          }`}
        >
          <span className="flex items-center gap-2">
            <CheckCircle2 className="size-4 shrink-0" />
            <span>{notice.message}</span>
          </span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            aria-label="Dismiss notice"
            className="cursor-pointer rounded p-1 hover:bg-black/5"
          >
            <X className="size-3.5" />
          </button>
        </div>
      )}

      <form onSubmit={handleSave} noValidate className="mt-5 space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="biz-name">Business name</Label>
            <div className="relative mt-1.5">
              <Building2
                className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-[#98a2b3]"
                aria-hidden="true"
              />
              <Input
                id="biz-name"
                value={name}
                onChange={(e) => setDraftName(e.target.value)}
                placeholder="Your business name"
                className="min-h-11 bg-card pl-10"
              />
            </div>
          </div>

          <div>
            <Label htmlFor="biz-phone">Phone</Label>
            <div className="relative mt-1.5">
              <Phone
                className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-[#98a2b3]"
                aria-hidden="true"
              />
              <Input
                id="biz-phone"
                type="tel"
                value={phone}
                onChange={(e) => setDraftPhone(e.target.value)}
                placeholder="+251 91 234 5678"
                className="min-h-11 bg-card pl-10"
              />
            </div>
          </div>
        </div>

        <div>
          <Label htmlFor="biz-address">Address</Label>
          <div className="relative mt-1.5">
            <MapPin
              className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-[#98a2b3]"
              aria-hidden="true"
            />
            <Input
              id="biz-address"
              value={address}
              onChange={(e) => setDraftAddress(e.target.value)}
              placeholder="Street, city, country"
              className="min-h-11 bg-card pl-10"
            />
          </div>
        </div>

        <div className="grid gap-3 rounded-xl border border-[#f2f4f7] bg-[#f8f9fc] p-4 text-xs sm:grid-cols-2">
          <div>
            <p className="text-[#667085]">Business owner</p>
            <p className="mt-0.5 font-semibold text-[#101828]">
              {serverData?.ownerName || "-"}
            </p>
          </div>
          <div>
            <p className="text-[#667085]">Owner email</p>
            <p className="mt-0.5 font-semibold text-[#101828]">
              {serverData?.ownerEmail || "-"}
            </p>
          </div>
        </div>

        <div className="flex justify-end pt-1">
          <Button
            type="submit"
            disabled={!isDirty || updateProfile.isPending}
            className="min-h-11 w-full bg-[#0d3b29] px-5 text-xs font-semibold hover:bg-primary sm:w-auto"
          >
            {updateProfile.isPending ? "Saving..." : "Save"}
          </Button>
        </div>
      </form>
    </section>
  );
}
