"use client";

import { Building2, Lock, Search } from "lucide-react";
import { useState } from "react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  useAdminApplications,
  useUpdateBusinessApproval,
} from "@/lib/hooks/platform/use-admin";

function formatDisplayDate(iso: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "2-digit",
    year: "numeric",
  });
}

export function BusinessesManagement() {
  const applicationsQuery = useAdminApplications();
  const updateApproval = useUpdateBusinessApproval();
  const records = applicationsQuery.data ?? [];
  const [searchQuery, setSearchQuery] = useState("");

  const approvedBusinesses = records.filter((r) => r.status === "APPROVED");
  const filtered = approvedBusinesses.filter((item) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      item.legalCompanyName.toLowerCase().includes(q) ||
      `${item.firstName} ${item.lastName}`.toLowerCase().includes(q) ||
      item.workEmail.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Platform Administration"
        title="Businesses"
        description="Approved business owners on the Warka Stocks platform."
      />

      <section className="min-w-0 rounded-xl border border-border bg-card shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-4 sm:px-6">
          <div className="relative w-full sm:max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search business or owner..."
              aria-label="Search approved businesses"
              className="pl-9"
            />
          </div>

          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
            <Building2 className="size-4 text-primary" />
            <span>{filtered.length} approved</span>
          </span>
        </div>

        {filtered.length === 0 ? (
          <div className="px-6 py-12 text-center text-sm text-muted-foreground">
            No approved businesses found.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] border-collapse text-left">
              <thead>
                <tr className="border-b border-border bg-muted/50 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  <th className="px-5 py-3 sm:px-6">Business Name</th>
                  <th className="px-4 py-3">Business Owner</th>
                  <th className="px-4 py-3">Location</th>
                  <th className="px-4 py-3">Approved Date</th>
                  <th className="px-5 py-3 text-right sm:px-6">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border text-xs">
                {filtered.map((business) => (
                  <tr key={business.id} className="hover:bg-muted/30">
                    <td className="px-5 py-3.5 font-semibold text-foreground sm:px-6">
                      {business.legalCompanyName}
                    </td>
                    <td className="px-4 py-3.5">
                      <p className="font-medium text-foreground">
                        {business.firstName} {business.lastName}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        {business.workEmail}
                      </p>
                    </td>
                    <td className="px-4 py-3.5 text-muted-foreground">
                      {business.city}, {business.country}
                    </td>
                    <td className="px-4 py-3.5 text-muted-foreground">
                      {formatDisplayDate(business.submittedAt)}
                    </td>
                    <td className="px-5 py-3.5 text-right sm:px-6">
                      <div className="inline-flex items-center justify-end gap-2">
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-success-soft px-2.5 py-0.5 text-[11px] font-semibold text-success">
                          <span className="size-1.5 rounded-full bg-success" />
                          Approved
                        </span>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={updateApproval.isPending}
                          onClick={() =>
                            void updateApproval.mutateAsync({
                              id: business.id,
                              status: "SUSPENDED",
                            })
                          }
                          className="h-7 px-2 text-[11px] text-danger hover:bg-danger-soft"
                        >
                          Suspend
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <div className="flex items-center gap-2.5 rounded-xl border border-primary/15 bg-secondary/45 px-4 py-3 text-xs text-secondary-foreground">
        <Lock className="size-4 shrink-0 text-primary" />
        <p>
          <strong>Privacy by Design:</strong> Super Admin sees approved account
          and registration status only — never business sales, stock, or
          customer records.
        </p>
      </div>
    </div>
  );
}
