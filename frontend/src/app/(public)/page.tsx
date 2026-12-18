import {
  ArrowRight,
  Building2,
  CheckCircle2,
  Leaf,
  Store,
  Truck,
  Warehouse,
} from "lucide-react";
import Link from "next/link";
import { HeroStorefrontVisual } from "@/components/public/PublicIllustrations";
import {
  AboutSection,
  ContactSection,
  FeaturesSection,
  HowItWorksSection,
} from "@/components/public/PublicSections";

const AUDIENCES = [
  { label: "Shop Owners", Icon: Store },
  { label: "Wholesalers", Icon: Building2 },
  { label: "Distributors", Icon: Truck },
  { label: "Warehouse Managers", Icon: Warehouse },
] as const;

export default function LandingPage() {
  return (
    <div>
      {/* Hero Section */}
      <section className="bg-[#f8faf9]">
        <div className="grid w-full items-center gap-8 px-4 py-8 sm:px-6 sm:py-10 lg:grid-cols-[0.86fr_1.14fr] lg:gap-12 lg:px-10 lg:py-12">
          <div className="min-w-0">
            <span className="inline-flex items-center gap-2 rounded-full border border-[#9fe3c2] bg-[#d3f3e3] px-3.5 py-1.5 text-[10px] font-bold uppercase tracking-wider text-[#08472e] sm:px-4 sm:text-[11px]">
              <Leaf className="size-3.5 shrink-0" />
              <span>Smarter Stock. Stronger Business.</span>
            </span>

            <h1 className="mt-5 max-w-[460px] text-[32px] font-extrabold leading-[1.08] tracking-[-0.025em] text-[#08472e] sm:text-5xl xl:text-[56px]">
              Take Control of Your Stock. Grow Your Business.
            </h1>

            <p className="mt-5 max-w-[450px] text-[15px] leading-relaxed text-[#52606d] sm:text-base">
              Manage your products, track your stock, and keep your business
              organized with Warka Stocks. Everything you need to manage your
              inventory, all in one simple place.
            </p>

            <div className="mt-7 flex flex-wrap items-center gap-3.5">
              <Link
                href="/register-business"
                className="inline-flex h-11 items-center gap-2 rounded-lg bg-[#08472e] px-6 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#063824]"
              >
                <span>Get Started</span>
                <ArrowRight className="size-4" />
              </Link>
              <a
                href="#features"
                className="inline-flex h-11 items-center gap-2 rounded-lg border border-[#d0d5dd] bg-white px-6 text-sm font-semibold text-[#101828] shadow-xs transition-colors hover:bg-[#f8f9fc]"
              >
                <span>Explore Features</span>
                <ArrowRight className="size-4" />
              </a>
            </div>

            <p className="mt-6 inline-flex items-center gap-2 text-xs text-[#52606d]">
              <CheckCircle2 className="size-4 text-[#08472e]" />
              <span>Simple stock management for growing businesses.</span>
            </p>
          </div>

          <HeroStorefrontVisual />
        </div>
      </section>

      {/* Audience Strip */}
      <section className="border-y border-[#eaecf0] bg-white px-6 py-5 lg:px-10">
        <div className="flex w-full flex-wrap items-center justify-between gap-4">
          <div className="text-xs leading-snug">
            <p className="text-[#667085]">Built for the people</p>
            <p className="font-bold text-[#101828]">behind every business.</p>
          </div>

          <div className="flex flex-wrap items-center gap-6 lg:gap-10">
            {AUDIENCES.map(({ label, Icon }) => (
              <div
                key={label}
                className="flex items-center gap-2.5 text-xs font-semibold text-[#344054]"
              >
                <span className="flex size-7 items-center justify-center rounded-md bg-secondary text-primary">
                  <Icon className="size-3.5" />
                </span>
                <span>{label}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      <FeaturesSection id="features" />
      <HowItWorksSection id="how-it-works" />
      <AboutSection id="about" />
      <ContactSection id="contact" layout="grid" />

      {/* Bottom Dark Green CTA Banner */}
      <section className="px-6 pb-16 pt-2 lg:px-10">
        <div className="flex w-full flex-col items-start justify-between gap-6 rounded-2xl bg-[#07422c] px-6 py-10 text-white shadow-lg sm:flex-row sm:items-center sm:px-10 sm:py-12">
          <div className="max-w-xl">
            <p className="text-[11px] font-semibold uppercase tracking-widest text-[#8fd0ae]">
              Ready to take control?
            </p>
            <h2 className="mt-2 text-2xl font-extrabold tracking-tight sm:text-3xl">
              Ready to Make Stock Management Easier?
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[#d1e7dc]">
              Give your business a clearer picture. Start managing your stock
              with confidence using Warka Stocks.
            </p>
          </div>

          <div className="flex shrink-0 flex-col items-start sm:items-center">
            <Link
              href="/register-business"
              className="inline-flex h-11 items-center gap-2 rounded-lg bg-[#e6f4ec] px-5 text-sm font-semibold text-[#07422c] shadow-sm transition-colors hover:bg-white"
            >
              <span>Get Started Today</span>
              <ArrowRight className="size-4" />
            </Link>
            <span className="mt-2 text-[11px] text-[#a6cbb8]">
              Simple to set up. Built for your team.
            </span>
          </div>
        </div>
      </section>
    </div>
  );
}
