import {
  ArrowRight,
  Building2,
  CheckCircle2,
  Store,
  Truck,
  Warehouse,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import heroImage from "@/assets/hero_section.jpeg";
import { BackendWarmup } from "@/components/auth/BackendWarmup";
import {
  AboutSection,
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
      <BackendWarmup />
      {/* Hero Section */}
      <section
        id="home"
        className="relative -mt-[68px] scroll-mt-20 overflow-hidden bg-background pt-[68px] sm:-mt-[76px] sm:pt-[76px]"
      >
        <Image
          src={heroImage}
          alt="Warka Stocks warehouse and multi-store inventory overview"
          fill
          priority
          quality={95}
          className="object-cover object-right"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-background/95 via-background/55 via-45% to-transparent lg:from-background/95 lg:via-background/30 lg:via-40% lg:to-transparent"
        />

        <div className="relative mx-auto flex min-h-[540px] w-full max-w-6xl items-center px-4 py-14 sm:min-h-[600px] sm:px-6 sm:py-16 lg:min-h-[calc(100vh-4.75rem)] lg:px-8 lg:py-20">
          <div className="min-w-0 max-w-[520px]">
            <h1 className="max-w-[490px] font-serif text-4xl font-bold leading-[1.08] tracking-tight text-foreground sm:text-5xl xl:text-[56px]">
              Take Control of Your Stock.{" "}
              <span className="italic text-primary">Grow Your Business.</span>
            </h1>

            <p className="mt-5 max-w-[450px] text-[15px] leading-relaxed text-muted-foreground sm:text-base">
              Manage your products, track your stock, and keep your business
              organized with Warka Stocks. Everything you need to manage your
              inventory, all in one simple place.
            </p>

            <div className="mt-7 flex flex-wrap items-center gap-3.5">
              <Link
                href="/register-business"
                className="inline-flex h-11 items-center gap-2 rounded-full bg-primary px-6 text-sm font-semibold text-primary-foreground shadow-sm transition-colors hover:bg-primary/90"
              >
                <span>Get Started</span>
                <ArrowRight className="size-4" />
              </Link>
              <a
                href="#features"
                className="inline-flex h-11 items-center gap-2 rounded-full border border-border bg-card px-6 text-sm font-semibold text-foreground shadow-xs transition-colors hover:bg-secondary/60"
              >
                <span>Explore Features</span>
                <ArrowRight className="size-4" />
              </a>
            </div>

            <p className="mt-6 inline-flex items-center gap-2 text-xs text-muted-foreground">
              <CheckCircle2 className="size-4 text-primary" />
              <span>Simple stock management for growing businesses.</span>
            </p>
          </div>
        </div>
      </section>

      {/* Audience Strip */}
      <section className="border-y border-border bg-card px-6 py-5 lg:px-10">
        <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center justify-between gap-4">
          <div className="text-xs leading-snug">
            <p className="text-muted-foreground">Built for the people</p>
            <p className="font-bold text-foreground">behind every business.</p>
          </div>

          <div className="flex flex-wrap items-center gap-3 lg:gap-4">
            {AUDIENCES.map(({ label, Icon }) => (
              <div
                key={label}
                className="flex items-center gap-2 rounded-full border border-border bg-background px-3.5 py-1.5 text-xs font-semibold text-foreground"
              >
                <span className="flex size-6 items-center justify-center rounded-full bg-secondary text-primary">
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
    </div>
  );
}
