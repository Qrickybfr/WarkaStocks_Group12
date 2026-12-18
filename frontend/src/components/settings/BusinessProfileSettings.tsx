"use client";

import {
  Briefcase,
  Building2,
  CheckCircle2,
  ChevronDown,
  Eye,
  EyeOff,
  FileText,
  Lock,
  Mail,
  MapPin,
  Phone,
  X,
} from "lucide-react";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const SECTORS = [
  "Wholesale & FMCG Distribution",
  "Retail & Consumer Goods",
  "Industrial Supplies & Logistics",
  "Electronics & Mobile",
  "Healthcare & Pharmaceuticals",
] as const;

const INITIAL_PROFILE = {
  logoName: "addistrading_logo.png",
  legalName: "Addis Trading & Distribution PLC",
  tin: "004892141-ET",
  sector: "Wholesale & FMCG Distribution",
  email: "contact@addistrading.et",
  phone: "+251 911 234 567",
  address: "Bole Sub-City, Woreda 03, Addis Ababa, Ethiopia",
};

export function BusinessProfileSettings() {
  const [profile, setProfile] = useState(INITIAL_PROFILE);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [notice, setNotice] = useState<{
    tone: "success" | "error";
    message: string;
  } | null>(null);
  const logoInputRef = useRef<HTMLInputElement>(null);

  function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    if (!profile.legalName.trim() || !profile.email.trim()) {
      setNotice({
        tone: "error",
        message: "Business Legal Name and Email Address are required.",
      });
      return;
    }
    setNotice({
      tone: "success",
      message: `Business profile saved for ${profile.legalName}.`,
    });
  }

  function handleUpdatePassword(e: React.FormEvent) {
    e.preventDefault();
    if (!currentPassword || newPassword.length < 10) {
      setNotice({
        tone: "error",
        message:
          "Enter your current password and a new password of at least 10 characters.",
      });
      return;
    }
    setCurrentPassword("");
    setNewPassword("");
    setNotice({
      tone: "success",
      message: "Workspace password updated successfully.",
    });
  }

  return (
    <div className="space-y-5">
      {notice && (
        <div
          role="status"
          className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs font-medium ${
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

      <div className="grid items-start gap-6 lg:grid-cols-[1.55fr_1fr]">
        {/* Left Card: Business Profile */}
        <form
          onSubmit={handleSaveProfile}
          className="rounded-xl border border-[#eaecf0] bg-card p-6 shadow-2xs"
        >
          <div>
            <h2 className="text-base font-bold text-[#101828]">
              Business Profile
            </h2>
            <p className="mt-1 text-xs text-[#667085]">
              These are your company details visible on sales invoices and
              operational manifests.
            </p>
          </div>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#eaecf0] bg-[#f8f9fc] px-4 py-3">
            <div className="flex items-center gap-3">
              <div className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-[#eaecf0] bg-card text-primary">
                <Building2 className="size-5" />
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="font-semibold text-[#101828]">
                  {profile.logoName}
                </span>
                <span className="rounded bg-success-soft px-2 py-0.5 text-[10px] font-bold uppercase text-success">
                  Active
                </span>
              </div>
            </div>

            <input
              ref={logoInputRef}
              type="file"
              accept="image/*"
              className="sr-only"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) {
                  setProfile((prev) => ({ ...prev, logoName: file.name }));
                }
              }}
            />
            <button
              type="button"
              onClick={() => logoInputRef.current?.click()}
              className="cursor-pointer text-xs font-semibold text-[#344054] hover:text-primary"
            >
              Change
            </button>
          </div>

          <div className="mt-5 space-y-4">
            <div>
              <Label htmlFor="biz-legalName">Business Legal Name</Label>
              <div className="relative mt-1.5">
                <Building2 className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-[#98a2b3]" />
                <Input
                  id="biz-legalName"
                  value={profile.legalName}
                  onChange={(e) =>
                    setProfile((p) => ({ ...p, legalName: e.target.value }))
                  }
                  className="bg-card pl-10"
                />
              </div>
            </div>

            <div>
              <Label htmlFor="biz-tin">Tax Identification Number (TIN)</Label>
              <div className="relative mt-1.5">
                <FileText className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-[#98a2b3]" />
                <Input
                  id="biz-tin"
                  value={profile.tin}
                  onChange={(e) =>
                    setProfile((p) => ({ ...p, tin: e.target.value }))
                  }
                  className="bg-card pl-10"
                />
              </div>
            </div>

            <div>
              <Label htmlFor="biz-sector">Business Sector</Label>
              <div className="relative mt-1.5">
                <Briefcase className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-[#98a2b3]" />
                <select
                  id="biz-sector"
                  value={profile.sector}
                  onChange={(e) =>
                    setProfile((p) => ({ ...p, sector: e.target.value }))
                  }
                  className="h-11 w-full cursor-pointer appearance-none rounded-lg border border-input bg-card pl-10 pr-9 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-ring/20"
                >
                  {SECTORS.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
                <ChevronDown className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-[#667085]" />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="biz-email">Email Address</Label>
                <div className="relative mt-1.5">
                  <Mail className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-[#98a2b3]" />
                  <Input
                    id="biz-email"
                    type="email"
                    value={profile.email}
                    onChange={(e) =>
                      setProfile((p) => ({ ...p, email: e.target.value }))
                    }
                    className="bg-card pl-10"
                  />
                </div>
              </div>

              <div>
                <Label htmlFor="biz-phone">Phone Number</Label>
                <div className="relative mt-1.5">
                  <Phone className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-[#98a2b3]" />
                  <Input
                    id="biz-phone"
                    type="tel"
                    value={profile.phone}
                    onChange={(e) =>
                      setProfile((p) => ({ ...p, phone: e.target.value }))
                    }
                    className="bg-card pl-10"
                  />
                </div>
              </div>
            </div>

            <div>
              <Label htmlFor="biz-address">Physical Address / City</Label>
              <div className="relative mt-1.5">
                <MapPin className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-[#98a2b3]" />
                <Input
                  id="biz-address"
                  value={profile.address}
                  onChange={(e) =>
                    setProfile((p) => ({ ...p, address: e.target.value }))
                  }
                  className="bg-card pl-10"
                />
              </div>
            </div>
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-end gap-3 border-t border-[#f2f4f7] pt-5">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setProfile(INITIAL_PROFILE);
                setNotice(null);
              }}
              className="h-10 px-5 text-xs"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              className="h-10 bg-[#0d3b29] px-5 text-xs font-semibold hover:bg-primary"
            >
              Save Changes
            </Button>
          </div>
        </form>

        {/* Right Column */}
        <div className="space-y-5">
          <form
            onSubmit={handleUpdatePassword}
            className="rounded-xl border border-[#eaecf0] bg-card p-6 shadow-2xs"
          >
            <h2 className="text-base font-bold text-[#101828]">
              Update Password
            </h2>
            <p className="mt-1 text-xs text-[#667085]">
              Ensure your account is using a long, random password to stay
              secure.
            </p>

            <div className="mt-4 space-y-3.5">
              <div>
                <Label htmlFor="profile-curr-pass">Current Password</Label>
                <div className="relative mt-1.5">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-[#98a2b3]" />
                  <Input
                    id="profile-curr-pass"
                    type={showCurrent ? "text" : "password"}
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="Enter current password"
                    className="bg-card pl-10 pr-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowCurrent((p) => !p)}
                    aria-label="Toggle current password visibility"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer text-[#667085]"
                  >
                    {showCurrent ? (
                      <EyeOff className="size-4" />
                    ) : (
                      <Eye className="size-4" />
                    )}
                  </button>
                </div>
              </div>

              <div>
                <Label htmlFor="profile-new-pass">New Password</Label>
                <div className="relative mt-1.5">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-[#98a2b3]" />
                  <Input
                    id="profile-new-pass"
                    type={showNew ? "text" : "password"}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Enter new password"
                    className="bg-card pl-10 pr-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNew((p) => !p)}
                    aria-label="Toggle new password visibility"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer text-[#667085]"
                  >
                    {showNew ? (
                      <EyeOff className="size-4" />
                    ) : (
                      <Eye className="size-4" />
                    )}
                  </button>
                </div>
              </div>
            </div>

            <Button
              type="submit"
              className="mt-5 h-10 w-full bg-[#0d3b29] text-xs font-semibold hover:bg-primary"
            >
              Update Password
            </Button>
          </form>

          <div className="rounded-xl border border-[#eaecf0] bg-card p-6 shadow-2xs">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-[#98a2b3]">
                Workspace Plan
              </span>
              <span className="rounded-full bg-success-soft px-2.5 py-0.5 text-[10px] font-semibold text-success">
                Active Tier 1
              </span>
            </div>
            <p className="mt-2 text-sm font-bold text-[#101828]">
              Enterprise Multi-Warehouse
            </p>
            <div className="mt-4 flex items-center justify-between border-t border-[#f2f4f7] pt-3 text-xs">
              <span className="text-[#667085]">Next billing renewal</span>
              <span className="font-semibold text-[#101828]">Mar 31, 2027</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
