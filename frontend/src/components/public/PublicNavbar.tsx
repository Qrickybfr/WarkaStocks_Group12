"use client";

import { ArrowRight, Menu, X } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import logo from "@/assets/Warks_stocks_logo.png";
import { cn } from "@/lib/utils";

const PUBLIC_NAV_LINKS = [
  { label: "Home", href: "/" },
  { label: "Features", href: "/features" },
  { label: "How It Works", href: "/how-it-works" },
  { label: "About Us", href: "/about" },
  { label: "Contact", href: "/contact" },
] as const;

export function PublicNavbar() {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 w-full border-b border-[#f0f2f4] bg-white/95 backdrop-blur">
      <div className="flex h-[72px] w-full items-center justify-between gap-3 px-4 sm:px-8 lg:px-10">
        <Link
          href="/"
          className="flex items-center gap-2.5"
          onClick={() => setMobileOpen(false)}
        >
          <div className="flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-lg">
            <Image
              src={logo}
              alt="Warka Stocks logo"
              width={36}
              height={36}
              className="h-full w-full scale-[1.85] object-contain"
              priority
            />
          </div>

          <span className="text-[17px] font-bold tracking-tight text-[#08472e]">
            Warka Stocks
          </span>
        </Link>

        <nav
          aria-label="Public navigation"
          className="hidden items-center gap-7 md:flex"
        >
          {PUBLIC_NAV_LINKS.map((item) => {
            const active = pathname === item.href;

            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "relative py-1 text-sm transition-colors",
                  active
                    ? "font-semibold text-[#0d3b29]"
                    : "font-medium text-[#475467] hover:text-primary",
                )}
              >
                {item.label}

                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute -bottom-1 left-1/2 size-1.5 -translate-x-1/2 rounded-full bg-primary"
                  />
                )}
              </Link>
            );
          })}
        </nav>

        <div className="hidden items-center gap-5 md:flex">
          <Link
            href="/select-role"
            className="text-sm font-medium text-[#101828] transition-colors hover:text-[#08472e]"
          >
            Log In
          </Link>

          <Link
            href="/register-business"
            className="inline-flex h-11 items-center gap-2 rounded-lg bg-[#08472e] px-5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-[#063824]"
          >
            <span>Get Started</span>
            <ArrowRight className="size-4" />
          </Link>
        </div>

        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          aria-label={mobileOpen ? "Close menu" : "Open menu"}
          aria-expanded={mobileOpen}
          className="flex size-10 items-center justify-center rounded-lg text-[#475467] hover:bg-muted md:hidden"
        >
          {mobileOpen ? <X className="size-5" /> : <Menu className="size-5" />}
        </button>
      </div>

      {mobileOpen && (
        <div className="border-t border-[#eaecf0] bg-card px-4 py-4 md:hidden">
          <nav
            className="flex flex-col gap-1"
            aria-label="Mobile navigation"
          >
            {PUBLIC_NAV_LINKS.map((item) => {
              const active = pathname === item.href;

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className={cn(
                    "flex items-center justify-between rounded-lg px-3 py-2.5 text-sm",
                    active
                      ? "bg-secondary font-semibold text-primary"
                      : "font-medium text-[#475467] hover:bg-muted",
                  )}
                >
                  <span>{item.label}</span>

                  {active && (
                    <span className="size-1.5 rounded-full bg-primary" />
                  )}
                </Link>
              );
            })}
          </nav>

          <div className="mt-4 flex flex-col gap-2 border-t border-[#eaecf0] pt-4">
            <Link
              href="/select-role"
              onClick={() => setMobileOpen(false)}
              className="flex h-10 items-center justify-center rounded-lg border border-input bg-card text-sm font-medium text-foreground hover:bg-muted"
            >
              Log In
            </Link>

            <Link
              href="/register-business"
              onClick={() => setMobileOpen(false)}
              className="flex h-10 items-center justify-center gap-1.5 rounded-lg bg-primary text-sm font-semibold text-primary-foreground hover:bg-primary/90"
            >
              <span>Get Started</span>
              <ArrowRight className="size-4" />
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}