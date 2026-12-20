import {
  ArrowRight,
  Boxes,
  CheckCircle2,
  ClipboardCheck,
  History,
  Mail,
  MapPin,
  Package,
  Phone,
  ShieldCheck,
  ShoppingCart,
  TrendingUp,
  UserPlus,
  Warehouse,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import aboutUsImage from "@/assets/about_us.jpg";
import { cn } from "@/lib/utils";

const FEATURES = [
  {
    title: "Product Management",
    description:
      "Add, update, and organize all your products with clear prices and details.",
    Icon: Package,
  },
  {
    title: "Stock Tracking",
    description:
      "Know exactly how much stock you have and when you need to restock it.",
    Icon: Boxes,
  },
  {
    title: "Stock History",
    description:
      "See what came in, what went out, and understand every stock movement.",
    Icon: History,
  },
  {
    title: "Sales and Orders",
    description:
      "Organize customer orders and keep your business moving smoothly.",
    Icon: ShoppingCart,
  },
  {
    title: "Warehouse Management",
    description:
      "Organize your storage locations and know where your products are.",
    Icon: Warehouse,
  },
] as const;

const STEPS = [
  {
    step: 1,
    title: "Create Your Account",
    description: "Sign up and enter your basic information.",
    Icon: UserPlus,
  },
  {
    step: 2,
    title: "Register Your Business",
    description:
      "Enter your business details and submit your registration details.",
    Icon: ClipboardCheck,
  },
  {
    step: 3,
    title: "Get Verified",
    description:
      "Our team reviews and approves your business registration.",
    Icon: ShieldCheck,
  },
  {
    step: 4,
    title: "Start Managing Your Stock",
    description:
      "Add your products, track stock, and manage your business easily.",
    Icon: TrendingUp,
  },
] as const;

const CONTACT_ITEMS = [
  {
    title: "Email",
    value: "warkastocks@gmail.com",
    Icon: Mail,
  },
  {
    title: "Phone",
    value: "0912345678",
    Icon: Phone,
  },
  {
    title: "Location",
    value: "Location to be confirmed",
    Icon: MapPin,
  },
] as const;

function SectionBanner({
  eyebrow,
  titleStart,
  titleAccent,
  titleEnd = "",
  description,
}: {
  eyebrow: string;
  titleStart: string;
  titleAccent: string;
  titleEnd?: string;
  description: string;
}) {
  return (
    <div className="relative overflow-hidden border-y border-border bg-secondary/65 px-5 py-14 text-center sm:px-8 sm:py-16 lg:px-12">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-20 -top-20 size-56 rounded-full border border-primary/10 bg-primary/[0.03]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-24 -right-20 size-64 rounded-full border border-primary/10 bg-primary/[0.03]"
      />

      <div className="relative mx-auto max-w-3xl">
        <p className="text-[11px] font-bold uppercase tracking-widest text-primary">
          {eyebrow}
        </p>
        <h2 className="mt-2 font-serif text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
          {titleStart}
          <span className="italic text-primary">{titleAccent}</span>
          {titleEnd}
        </h2>
        <div
          className="mt-3 flex items-center justify-center gap-2 text-primary/40"
          aria-hidden="true"
        >
          <span className="h-px w-8 bg-border" />
          <span className="size-1.5 rotate-45 bg-primary" />
          <span className="h-px w-8 bg-border" />
        </div>
        <p className="mt-3 text-sm leading-relaxed text-muted-foreground sm:text-base">
          {description}
        </p>
      </div>
    </div>
  );
}

export function FeaturesSection({ id }: { id?: string }) {
  return (
    <section id={id} className="scroll-mt-20 bg-background">
      <SectionBanner
        eyebrow="Everything Together"
        titleStart="A clearer picture of "
        titleAccent="your business."
        description="From your first product to your next warehouse, keep every part of your inventory organized in one simple place."
      />
      <div className="mx-auto w-full max-w-7xl px-6 py-14 sm:py-16 lg:px-10">
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-[11px] font-semibold uppercase tracking-widest text-primary">
            Less Busywork, More Growth
          </p>
          <h3 className="mt-2 font-serif text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
            Everything Your Business Needs in One Place
          </h3>
          <p className="mt-2 text-sm text-muted-foreground">
            Spend less time managing spreadsheets and more time growing your
            business.
          </p>
        </div>

        <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-6">
          {FEATURES.map(({ title, description, Icon }, index) => (
            <div
              key={title}
              className={cn(
                "rounded-2xl border border-border bg-card p-6 shadow-xs transition-all hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-md",
                index < 3 ? "lg:col-span-2" : "lg:col-span-3",
              )}
            >
              <div className="flex size-10 items-center justify-center rounded-lg bg-secondary text-primary">
                <Icon className="size-5" />
              </div>
              <h4 className="mt-4 font-serif text-lg font-bold text-foreground">
                {title}
              </h4>
              <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                {description}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

export function HowItWorksSection({ id }: { id?: string }) {
  return (
    <section id={id} className="scroll-mt-20 bg-background">
      <SectionBanner
        eyebrow=""
        titleStart="From getting started to "
        titleAccent="staying organized."
        description="A few straightforward steps bring you closer to a business with better stock control and less daily busywork."
      />
      <div className="mx-auto w-full max-w-7xl px-6 py-14 sm:py-16 lg:px-10">
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-[11px] font-bold uppercase tracking-widest text-primary">
            Simple From The Start
          </p>
          <h3 className="mt-2 font-serif text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
            Get Started in Four Simple Steps
          </h3>
          <p className="mt-2 text-sm text-muted-foreground">
            Getting started with Warka Stocks is easy. Follow these four steps
            to organize your business.
          </p>
        </div>

        <div className="relative mt-12 grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute left-[12%] right-[12%] top-8 hidden border-t border-dashed border-primary/30 lg:block"
          />

          {STEPS.map(({ step, title, description, Icon }) => (
            <div
              key={step}
              className="relative flex flex-col items-center text-center"
            >
              <div className="relative flex size-16 items-center justify-center rounded-full border border-border bg-card text-primary shadow-xs">
                <Icon className="size-6" />
                <span className="absolute -right-1 -top-1 flex size-6 items-center justify-center rounded-full bg-primary text-[11px] font-bold text-primary-foreground shadow-xs">
                  {step}
                </span>
              </div>
              <h4 className="mt-4 font-serif text-base font-bold text-foreground">
                {title}
              </h4>
              <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                {description}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

export function AboutSection({ id }: { id?: string }) {
  return (
    <section id={id} className="scroll-mt-20 bg-background">
      <SectionBanner
        eyebrow="Why Warka Stocks"
        titleStart="Behind every product is a "
        titleAccent="growing business."
        description="We believe better stock management should be within reach of every business, not just those with complicated software."
      />
      <div className="mx-auto w-full max-w-7xl px-6 py-14 sm:py-16 lg:px-10">
        <div className="grid items-center gap-10 lg:grid-cols-[1.08fr_1fr] lg:gap-16">
          <div className="relative overflow-hidden rounded-3xl border border-border bg-secondary/40 shadow-[0_14px_40px_rgba(16,35,26,0.08)]">
            <div className="relative aspect-[4/3] w-full">
              <Image
                src={aboutUsImage}
                alt="Warka Stocks inventory and warehouse operations"
                fill
                quality={92}
                className="object-cover"
              />
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-tr from-primary/10 via-transparent to-transparent"
              />
            </div>
          </div>

          <div>
            <h3 className="mt-2.5 font-serif text-3xl font-bold leading-tight tracking-tight text-foreground sm:text-4xl">
              Big ambitions.{" "}
              <span className="italic text-primary">
                Simpler stock management.
              </span>
            </h3>
            <p className="mt-4 text-sm leading-relaxed text-muted-foreground sm:text-[15px]">
              Running a business takes enough work. Keeping track of your
              products shouldn&apos;t make it harder.
            </p>
            <p className="mt-3 text-sm leading-relaxed text-muted-foreground sm:text-[15px]">
              Warka Stocks brings products, purchases, sales, and storage
              together in one simple place &mdash; so business owners and their
              teams can spend less time sorting things out and more time moving
              forward.
            </p>


            <Link
              href="/#features"
              className="mt-6 inline-flex h-11 items-center gap-2 rounded-full border border-border bg-card px-6 text-sm font-semibold text-foreground shadow-xs transition-colors hover:bg-secondary/60"
            >
              <span>Discover our features</span>
              <ArrowRight className="size-4" />
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}

export function ContactSection({
  id,
  layout = "grid",
}: {
  id?: string;
  layout?: "grid" | "stack";
}) {
  return (
    <section id={id} className="scroll-mt-20 bg-background">
      <SectionBanner
        eyebrow="Let's Talk Business"
        titleStart="A little help goes "
        titleAccent="a long way."
        description="Have a question about Warka Stocks or getting your business started? We'd love to hear from you."
      />
      <div className="mx-auto w-full max-w-7xl px-6 py-12 sm:py-14 lg:px-10">
        <div
          className={cn(
            layout === "stack"
              ? "mx-auto flex max-w-md flex-col gap-4"
              : "grid gap-5 sm:grid-cols-3",
          )}
        >
          {CONTACT_ITEMS.map(({ title, value, Icon }) => (
            <div
              key={title}
              className="flex flex-col items-center rounded-2xl border border-border bg-card px-6 py-7 text-center shadow-xs"
            >
              <div className="flex size-10 items-center justify-center rounded-lg bg-secondary text-primary">
                <Icon className="size-4" />
              </div>
              <h3 className="mt-4 font-serif text-base font-bold text-foreground">
                {title}
              </h3>
              <p className="mt-1 text-xs font-medium text-primary">{value}</p>
            </div>
          ))}
        </div>

        <p className="mt-8 text-center text-xs leading-relaxed text-muted-foreground">
          Reach out with your questions about Warka Stocks.
          <br />
          We look forward to helping you get your business organized.
        </p>
      </div>
    </section>
  );
}
