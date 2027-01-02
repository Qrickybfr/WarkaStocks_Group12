"use client";

import { ArrowRight, Menu, X } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import logo from "@/assets/Warks_stocks_logo.png";
import { cn } from "@/lib/utils";

const PUBLIC_NAV_LINKS = [
  { label: "Home", href: "/#home", sectionId: "home" },
  { label: "Features", href: "/#features", sectionId: "features" },
  { label: "How It Works", href: "/#how-it-works", sectionId: "how-it-works" },
  { label: "About Us", href: "/#about", sectionId: "about" },
  { label: "Contact", href: "/contact", sectionId: null },
] as const;

export function PublicNavbar({
  dashboardHref = null,
}: {
  dashboardHref?: string | null;
}) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [activeSection, setActiveSection] = useState<string>("home");

  useEffect(() => {
    if (pathname !== "/") return;

    const sectionIds = PUBLIC_NAV_LINKS.map((item) => item.sectionId).filter(
      (id): id is Exclude<typeof id, null> => id !== null,
    );
    const elements = sectionIds
      .map((id) => document.getElementById(id))
      .filter((el): el is HTMLElement => el !== null);

    if (elements.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio);
        if (visible.length > 0 && visible[0].target.id) {
          setActiveSection(visible[0].target.id);
        }
      },
      {
        rootMargin: "-25% 0px -55% 0px",
        threshold: [0.1, 0.25, 0.5],
      },
    );

    for (const el of elements) {
      observer.observe(el);
    }

    return () => observer.disconnect();
  }, [pathname]);

  function handleNavClick(
    e: React.MouseEvent<HTMLAnchorElement>,
    sectionId: string | null,
  ) {
    setMobileOpen(false);
    if (!sectionId || pathname !== "/") return;

    const target = document.getElementById(sectionId);
    if (!target) return;

    e.preventDefault();
    setActiveSection(sectionId);
    target.scrollIntoView({ behavior: "smooth", block: "start" });
    window.history.replaceState(null, "", `/#${sectionId}`);
  }

  return (
    <header className="sticky top-0 z-40 w-full px-3 pt-3 sm:px-6 lg:px-8">
      <div className="mx-auto flex h-14 w-full max-w-7xl items-center justify-between gap-3 rounded-full border border-border/80 bg-card/85 px-4 shadow-[0_8px_30px_rgba(16,35,26,0.06)] backdrop-blur-md sm:h-16 sm:px-6">
        <Link
          href="/"
          className="flex items-center gap-2.5 pl-1"
          onClick={() => setMobileOpen(false)}
        >
          <div className="flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-full">
            <Image
              src={logo}
              alt="Warka Stocks logo"
              width={36}
              height={36}
              className="h-full w-full scale-[1.85] object-contain"
              priority
            />
          </div>

          <span className="font-serif text-base font-bold tracking-tight text-foreground sm:text-lg">
            Warka Stocks
          </span>
        </Link>

        <nav
          aria-label="Public navigation"
          className="hidden items-center gap-1 md:flex"
        >
          {PUBLIC_NAV_LINKS.map((item) => {
            const active =
              item.sectionId !== null
                ? pathname === "/" && activeSection === item.sectionId
                : pathname === item.href;

            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={(e) => handleNavClick(e, item.sectionId)}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "rounded-full px-3.5 py-1.5 text-sm transition-colors",
                  active
                    ? "bg-secondary/85 font-semibold text-primary"
                    : "font-medium text-muted-foreground hover:bg-muted/70 hover:text-foreground",
                )}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="hidden items-center gap-2 md:flex">
          {dashboardHref ? (
            <Link
              href={dashboardHref}
              className="inline-flex h-10 items-center gap-2 rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground shadow-xs transition-colors hover:bg-primary/90"
            >
              <span>Dashboard</span>
              <ArrowRight className="size-4" />
            </Link>
          ) : (
            <>
              <Link
                href="/select-role"
                className="inline-flex h-10 items-center rounded-full px-4 text-sm font-medium text-foreground transition-colors hover:bg-muted/70 hover:text-primary"
              >
                Log In
              </Link>

              <Link
                href="/select-role"
                className="inline-flex h-10 items-center gap-2 rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground shadow-xs transition-colors hover:bg-primary/90"
              >
                <span>Get Started</span>
                <ArrowRight className="size-4" />
              </Link>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          aria-label={mobileOpen ? "Close menu" : "Open menu"}
          aria-expanded={mobileOpen}
          className="flex size-10 items-center justify-center rounded-full text-muted-foreground hover:bg-muted md:hidden"
        >
          {mobileOpen ? <X className="size-5" /> : <Menu className="size-5" />}
        </button>
      </div>

      {mobileOpen && (
        <div className="mx-auto mt-2 max-w-7xl rounded-2xl border border-border/80 bg-card/95 p-4 shadow-lg backdrop-blur-md md:hidden">
          <nav
            className="flex flex-col gap-1"
            aria-label="Mobile navigation"
          >
            {PUBLIC_NAV_LINKS.map((item) => {
              const active =
                item.sectionId !== null
                  ? pathname === "/" && activeSection === item.sectionId
                  : pathname === item.href;

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={(e) => handleNavClick(e, item.sectionId)}
                  className={cn(
                    "flex items-center justify-between rounded-lg px-3 py-2.5 text-sm",
                    active
                      ? "bg-secondary font-semibold text-primary"
                      : "font-medium text-muted-foreground hover:bg-muted",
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

          <div className="mt-4 flex flex-col gap-2 border-t border-border pt-4">
            {dashboardHref ? (
              <Link
                href={dashboardHref}
                onClick={() => setMobileOpen(false)}
                className="flex h-11 items-center justify-center gap-1.5 rounded-full bg-primary text-sm font-semibold text-primary-foreground hover:bg-primary/90"
              >
                <span>Dashboard</span>
                <ArrowRight className="size-4" />
              </Link>
            ) : (
              <>
                <Link
                  href="/select-role"
                  onClick={() => setMobileOpen(false)}
                  className="flex h-11 items-center justify-center rounded-full border border-input bg-card text-sm font-medium text-foreground hover:bg-muted"
                >
                  Log In
                </Link>

                <Link
                  href="/select-role"
                  onClick={() => setMobileOpen(false)}
                  className="flex h-11 items-center justify-center gap-1.5 rounded-full bg-primary text-sm font-semibold text-primary-foreground hover:bg-primary/90"
                >
                  <span>Get Started</span>
                  <ArrowRight className="size-4" />
                </Link>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
