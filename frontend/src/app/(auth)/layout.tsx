import Image from "next/image";
import logo from "@/assets/Warks_stocks_logo.png";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex min-h-screen items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="mb-6 flex items-center justify-center gap-3">
          <div className="flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-xl">
            <Image
              src={logo}
              alt="Warka Stocks logo"
              width={56}
              height={56}
              className="h-full w-full scale-[1.85] object-contain"
              priority
            />
          </div>
          <span className="text-xl font-semibold">Warka Stocks</span>
        </div>
        <div className="rounded-xl border border-border bg-card p-6 shadow-sm">
          {children}
        </div>
      </div>
    </main>
  );
}
