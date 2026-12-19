"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Camera, ImageIcon, LoaderCircle, PencilLine } from "lucide-react";

import { Button } from "@/components/ui/button";
import type { ImportItem } from "@/types/inventory";

const MAX_FILE_SIZE = 5 * 1024 * 1024;
const ACCEPTED_TYPES = ["image/jpeg", "image/png", "image/webp"];

export function PhotoImportClient() {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [previewUrl, setPreviewUrl] = useState("");
  const [fileName, setFileName] = useState("");
  const [error, setError] = useState("");
  const [isReading, setIsReading] = useState(false);

  function createDemoRows(): ImportItem[] {
    return [
      {
        id: crypto.randomUUID(),
        rawName: "Water",
        name: "Bottled Water",
        quantity: 24,
        unit: "Carton",
        matchedProductId: "prod-3",
        confidence: 0.92,
        action: "UPDATE",
      },
      {
        id: crypto.randomUUID(),
        rawName: "Cleaning liquid",
        name: "Cleaning Liquid",
        quantity: null,
        unit: "Bottle",
        matchedProductId: null,
        confidence: 0.58,
        action: "CREATE",
        sku: "",
        price: "",
        costPrice: "",
      },
    ];
  }

  function openReview() {
    const jobId = crypto.randomUUID();
    sessionStorage.setItem(
      `warka-import-${jobId}`,
      JSON.stringify(createDemoRows())
    );
    router.push(`/ai/import/${jobId}`);
  }

  function handleFile(file?: File) {
    setError("");

    if (!file) return;
    if (!ACCEPTED_TYPES.includes(file.type)) {
      setError("Choose a JPEG, PNG or WebP image.");
      return;
    }
    if (file.size > MAX_FILE_SIZE) {
      setError("The image must be 5 MB or smaller.");
      return;
    }

    setFileName(file.name);
    setPreviewUrl(URL.createObjectURL(file));
  }

  function processPhoto() {
    if (!previewUrl) {
      setError("Choose or take a photo before continuing.");
      return;
    }

    setIsReading(true);
    window.setTimeout(() => {
      setIsReading(false);
      openReview();
    }, 900);
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-4 md:p-6">
      <div>
        <h1 className="font-serif text-3xl font-bold tracking-tight text-foreground">
          Import stock from a photo
        </h1>
        <p className="mt-1.5 text-sm text-muted-foreground">
          Take a photo of a stock record and review the result before saving.
        </p>
      </div>

      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        capture="environment"
        className="hidden"
        onChange={(event) => handleFile(event.target.files?.[0])}
      />

      <div className="group relative overflow-hidden rounded-2xl border border-border bg-card p-5 shadow-xs transition-all duration-200 hover:border-primary/40 hover:border-t-2 hover:border-t-primary hover:bg-secondary/60 hover:shadow-[0_12px_32px_rgba(11,93,63,0.1)]">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-12 -top-12 size-44 rounded-full bg-secondary/80 opacity-0 transition-opacity duration-200 group-hover:opacity-100"
        />

        <div className="relative rounded-xl border border-dashed border-primary/25 p-6 transition-colors group-hover:border-primary/45 sm:p-10">
          {previewUrl ? (
            <div className="space-y-4">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={previewUrl}
                alt="Selected stock record"
                className="mx-auto max-h-80 rounded-lg border border-border bg-card object-contain"
              />
              <p className="truncate text-center text-sm text-muted-foreground">
                {fileName}
              </p>
            </div>
          ) : (
            <div className="flex min-h-44 flex-col items-center justify-center gap-3 text-center">
              <div className="flex size-16 items-center justify-center rounded-full bg-secondary text-primary ring-4 ring-secondary/50 transition-colors duration-200 group-hover:bg-primary group-hover:text-primary-foreground">
                <ImageIcon className="size-7" aria-hidden="true" />
              </div>
              <p className="font-serif text-xl font-bold text-foreground">
                Add a stock record photo
              </p>
              <p className="text-sm text-muted-foreground">
                JPEG, PNG or WebP, up to 5 MB
              </p>
            </div>
          )}

          {error && (
            <p
              className="mt-4 rounded-lg bg-danger-soft p-3 text-center text-sm text-danger"
              role="alert"
            >
              {error}
            </p>
          )}

          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <Button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="rounded-full px-6 font-semibold shadow-sm"
            >
              <Camera className="size-4" aria-hidden="true" />
              <span>Take or choose photo</span>
            </Button>

            {previewUrl && (
              <Button
                type="button"
                variant="outline"
                disabled={isReading}
                onClick={processPhoto}
                className="rounded-full px-6 font-semibold"
              >
                {isReading ? (
                  <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
                ) : null}
                <span>
                  {isReading ? "Reading your photo..." : "Continue to review"}
                </span>
              </Button>
            )}
          </div>
        </div>
      </div>

      <div className="group relative flex flex-col justify-between gap-4 overflow-hidden rounded-2xl border border-border bg-card px-6 py-5 shadow-xs transition-all duration-200 hover:border-primary/40 hover:border-t-2 hover:border-t-primary hover:bg-secondary/60 hover:shadow-[0_10px_28px_rgba(11,93,63,0.08)] sm:flex-row sm:items-center">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-10 top-1/2 size-44 -translate-y-1/2 rounded-full bg-secondary/80 opacity-0 transition-opacity duration-200 group-hover:opacity-100"
        />

        <div className="relative">
          <p className="font-serif text-lg font-bold text-foreground">
            AI unavailable?
          </p>
          <p className="mt-0.5 text-sm text-muted-foreground">
            Enter the stock rows manually.
          </p>
        </div>

        <Button
          type="button"
          variant="outline"
          onClick={openReview}
          className="relative rounded-full border-primary/40 bg-card px-5 font-semibold text-primary hover:bg-secondary/70"
        >
          <PencilLine className="size-4" aria-hidden="true" />
          <span>Enter manually</span>
        </Button>
      </div>
    </div>
  );
}
