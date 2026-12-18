"use client";

import {
  ArrowLeft,
  ArrowRight,
  Boxes,
  Building2,
  ShieldCheck,
  ShoppingCart,
} from "lucide-react";
import Link from "next/link";
import { WarkaLogoMark } from "@/components/auth/AuthIcons";
import type { Role } from "@/types/platform";

const ROLE_CARDS: {
  role: Role;
  title: string;
  description: string;
  Icon: typeof Building2;
}[] = [
  {
    role: "BUSINESS_ADMIN",
    title: "Business Owner",
    description:
      "Manage your business dashboard, staff accounts, inventory rules, purchasing, and reports.",
    Icon: Building2,
  },
  {
    role: "STOREKEEPER",
    title: "Storekeeper",
    description:
      "Track stock levels, receive supplier deliveries, adjust counts, and transfer items between depots.",
    Icon: Boxes,
  },
  {
    role: "SALES_REP",
    title: "Sales Representative",
    description:
      "Create customer sales orders, browse available stock, and manage customer records.",
    Icon: ShoppingCart,
  },
  {
    role: "SUPER_ADMIN",
    title: "Super Admin",
    description:
      "Oversee platform business registrations, approvals, account status, and owner reset requests.",
    Icon: ShieldCheck,
  },
];

export function RoleSelection() {
  return (
    <div className="mx-auto w-full max-w-4xl">
      <div className="mb-6 flex items-center justify-between gap-2">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#667085] transition-colors hover:text-primary"
        >
          <ArrowLeft className="size-3.5" aria-hidden="true" />
          <span>Back to Home</span>
        </Link>
      </div>

      <div className="flex flex-col items-center text-center">
        <WarkaLogoMark />
        <h1 className="mt-4 font-serif text-3xl font-bold tracking-tight text-[#0d3b29] sm:text-4xl">
          Warka Stocks
        </h1>
        <p className="mt-2 max-w-md text-sm text-[#667085]">
          Select your role to continue to sign in. Your actual permissions are
          always verified by your authenticated account.
        </p>
      </div>

      <div className="mt-8 grid gap-4 sm:grid-cols-2">
        {ROLE_CARDS.map(({ role, title, description, Icon }) => (
          <Link
            key={role}
            href={`/login?role=${role}`}
            className="group flex flex-col justify-between rounded-2xl border border-[#eaecf0] bg-card p-6 shadow-[0_6px_24px_rgba(16,35,26,0.05)] transition-all hover:border-primary/40 hover:shadow-[0_10px_28px_rgba(11,93,63,0.1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
          >
            <div>
              <div className="flex size-12 items-center justify-center rounded-xl bg-secondary text-primary transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
                <Icon className="size-6" aria-hidden="true" />
              </div>
              <h2 className="mt-4 text-lg font-bold tracking-tight text-[#101828]">
                {title}
              </h2>
              <p className="mt-1.5 text-sm leading-relaxed text-[#667085]">
                {description}
              </p>
            </div>

            <div className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-primary">
              <span>Continue</span>
              <ArrowRight
                className="size-4 transition-transform group-hover:translate-x-0.5"
                aria-hidden="true"
              />
            </div>
          </Link>
        ))}
      </div>

      <p className="mt-7 text-center text-sm text-[#667085]">
        New business owner?{" "}
        <Link
          href="/register-business"
          className="font-semibold text-primary underline underline-offset-2 hover:text-primary/80"
        >
          Register your business
        </Link>
      </p>

      <p className="mt-4 text-center text-[11px] text-[#98a2b3]">
        Note: Selecting a role only prepares the sign-in screen and does not
        grant access permissions.
      </p>
    </div>
  );
}
