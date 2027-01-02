"use client";

import {
  ArrowLeft,
  ArrowRight,
  ShieldCheck,
  User,
} from "lucide-react";
import Link from "next/link";
import { WarkaLogoMark } from "@/components/auth/AuthIcons";
import type { Role } from "@/types/platform";

const PRIMARY_ROLE_CARDS: {
  role: Role;
  title: string;
  description: string;
}[] = [
  {
    role: "BUSINESS_ADMIN",
    title: "Business Owner",
    description:
      "Manage your business dashboard, staff accounts, inventory rules, purchasing, and reports.",
  },
  {
    role: "STOREKEEPER",
    title: "Storekeeper",
    description:
      "Track stock levels, receive supplier deliveries, adjust counts, and transfer items between depots.",
  },
  {
    role: "SALES_REP",
    title: "Sales Representative",
    description:
      "Create customer sales orders, browse available stock, and manage customer records.",
  },
];

/** Shown before sign-in: a visitor picks how to sign in, or registers a business. */
export function RoleEntry() {
  return (
    <div className="mx-auto w-full max-w-5xl">
      <div className="mb-6 flex items-center justify-between gap-2">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-primary"
        >
          <ArrowLeft className="size-3.5" aria-hidden="true" />
          <span>Back to Home</span>
        </Link>
      </div>

      <div className="flex flex-col items-center text-center">
        <WarkaLogoMark />
        <h1 className="mt-4 font-serif text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
          Warka Stocks
        </h1>
        <div className="mt-2.5 flex items-center gap-2 text-primary/40" aria-hidden="true">
          <span className="h-px w-8 bg-border" />
          <span className="size-1.5 rotate-45 bg-primary" />
          <span className="h-px w-8 bg-border" />
        </div>
        <p className="mt-2.5 max-w-md text-sm text-muted-foreground">
          Select your role to continue to sign in. Each one only accepts
          accounts that have that role.
        </p>
      </div>

      <div className="mt-10 grid gap-5 md:grid-cols-3">
        {PRIMARY_ROLE_CARDS.map(({ role, title, description }) => (
          <Link
            key={role}
            href={`/login?role=${role}`}
            className="group flex flex-col items-center justify-between rounded-2xl border border-transparent bg-transparent px-6 py-8 text-center transition-all duration-200 hover:-translate-y-1 hover:border-primary/35 hover:bg-secondary/70 hover:shadow-[0_14px_34px_rgba(11,93,63,0.14)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <div className="flex flex-col items-center">
              <div className="flex size-28 items-center justify-center rounded-full bg-primary text-primary-foreground ring-8 ring-secondary transition-transform duration-200 group-hover:scale-105 group-hover:ring-secondary/90">
                <User className="size-11" strokeWidth={1.75} aria-hidden="true" />
              </div>

              <h2 className="mt-6 font-serif text-xl font-bold tracking-tight text-foreground">
                {title}
              </h2>

              <p className="mt-2 text-xs leading-relaxed text-muted-foreground sm:text-sm">
                {description}
              </p>
            </div>

            <span className="mt-6 inline-flex min-h-11 items-center gap-2 rounded-full bg-primary px-6 text-sm font-semibold text-primary-foreground shadow-xs transition-colors group-hover:bg-primary/90">
              <span>Sign in</span>
              <ArrowRight
                className="size-4 transition-transform group-hover:translate-x-0.5"
                aria-hidden="true"
              />
            </span>
          </Link>
        ))}
      </div>

      <div className="mt-10 flex flex-wrap items-center justify-center gap-4 border-t border-border pt-6 text-sm">
        <div className="flex flex-wrap items-center justify-center gap-2.5">
          <span className="text-muted-foreground">Running a new business?</span>
          <Link
            href="/register-business"
            className="inline-flex min-h-11 items-center rounded-full border border-primary/35 bg-card px-5 text-sm font-semibold text-primary transition-colors hover:bg-secondary/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            Register your business
          </Link>
        </div>

        <Link
          href="/login?role=SUPER_ADMIN"
          className="inline-flex min-h-11 items-center gap-1.5 px-3 text-sm font-semibold text-primary transition-colors hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <ShieldCheck className="size-4" aria-hidden="true" />
          <span>Super Admin sign in</span>
        </Link>
      </div>
    </div>
  );
}
