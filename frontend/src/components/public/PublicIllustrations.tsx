import { Check } from "lucide-react";
import Image from "next/image";

export function HeroStorefrontVisual() {
  return (
    <div className="relative w-full">
      <div className="w-full overflow-hidden rounded-xl bg-[#eef1f5]">
        <Image
          src="/images/hero-storefront.jpg"
          alt="Warka Stocks storefront and parcel delivery visualization"
          width={843}
          height={565}
          className="h-auto w-full object-cover"
          priority
        />
      </div>

      <div className="mt-3 flex items-center gap-3.5 rounded-xl border border-[#eaecf0] bg-card px-4 py-3 shadow-[0_12px_34px_rgba(16,35,26,0.12)] sm:absolute sm:bottom-3 sm:left-3 sm:mt-0 sm:px-5 sm:py-3.5 lg:-bottom-5 lg:-left-6">
        <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[#c5f0d9] text-[#08472e]">
          <Check className="size-4 stroke-[2.5]" />
        </div>
        <div className="leading-tight">
          <p className="text-[13px] font-bold text-[#101828]">
            Everything, in one place.
          </p>
          <p className="mt-0.5 text-xs text-[#667085]">
            A little less work. A lot more control.
          </p>
        </div>
      </div>
    </div>
  );
}

export function ShelfInventoryVisual() {
  return (
    <div className="aspect-[16/10] w-full overflow-hidden rounded-2xl border border-[#eaecf0] bg-[#eef2f6]">
      <Image
        src="/images/about-shelf.jpg"
        alt="Organized multi-tier inventory shelving rack"
        width={1376}
        height={768}
        className="h-full w-full scale-[1.22] object-cover object-center"
      />
    </div>
  );
}
