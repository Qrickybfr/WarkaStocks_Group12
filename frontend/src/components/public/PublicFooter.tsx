import { Mail, MapPin, Phone } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import logo from "@/assets/Warks_stocks_logo.png";

const QUICK_LINKS = [
  { label: "Home", href: "/#home" },
  { label: "Features", href: "/#features" },
  { label: "How It Works", href: "/#how-it-works" },
  { label: "About Us", href: "/#about" },
  { label: "Contact", href: "/contact" },
] as const;

export function PublicFooter() {
  return (
    <footer className="border-t border-[#eaecf0] bg-white">
      <div className="w-full px-6 py-12 lg:px-10">
        <div className="grid gap-10 md:grid-cols-3">
          <div>
            <Link href="/" className="inline-flex items-center gap-2.5">
              <div className="flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-lg">
                <Image
                  src={logo}
                  alt="Warka Stocks logo"
                  width={36}
                  height={36}
                  className="h-full w-full scale-[1.85] object-contain"
                />
              </div>
              <span className="text-base font-bold text-[#0d3b29]">
                Warka Stocks
              </span>
            </Link>
            <p className="mt-3 max-w-xs text-xs leading-relaxed text-[#667085]">
              Helping businesses manage products, track stock, and stay
              organized every day.
            </p>
            <div className="mt-4 flex items-center gap-2">
              <Link
                href="/contact"
                aria-label="Email Warka Stocks"
                className="flex size-8 items-center justify-center rounded-md border border-[#eaecf0] text-[#667085] transition-colors hover:border-primary/40 hover:text-primary"
              >
                <Mail className="size-3.5" />
              </Link>
              <Link
                href="/contact"
                aria-label="Phone Warka Stocks"
                className="flex size-8 items-center justify-center rounded-md border border-[#eaecf0] text-[#667085] transition-colors hover:border-primary/40 hover:text-primary"
              >
                <Phone className="size-3.5" />
              </Link>
              <Link
                href="/contact"
                aria-label="Location"
                className="flex size-8 items-center justify-center rounded-md border border-[#eaecf0] text-[#667085] transition-colors hover:border-primary/40 hover:text-primary"
              >
                <MapPin className="size-3.5" />
              </Link>
            </div>
          </div>

          <div>
            <h3 className="text-xs font-semibold text-[#101828]">Quick Links</h3>
            <ul className="mt-3 space-y-2 text-xs text-[#667085]">
              {QUICK_LINKS.map((link) => (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    className="transition-colors hover:text-primary"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h3 className="text-xs font-semibold text-[#101828]">Contact</h3>
            <ul className="mt-3 space-y-2.5 text-xs text-[#667085]">
              <li className="flex items-center gap-2">
                <Mail className="size-3.5 text-primary" />
                <span>warkastocks@gmail.com</span>
              </li>
              <li className="flex items-center gap-2">
                <Phone className="size-3.5 text-primary" />
                <span>0912345678</span>
              </li>
              <li className="flex items-center gap-2">
                <MapPin className="size-3.5 text-primary" />
                <span>Location to be confirmed</span>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-wrap items-center justify-between gap-3 border-t border-[#f2f4f7] pt-6 text-[11px] text-[#98a2b3]">
          <span>&copy; 2026 Warka Stocks. All rights reserved.</span>
          <span>Built for your business. Designed for simplicity.</span>
        </div>
      </div>
    </footer>
  );
}
