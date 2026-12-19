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
    <div className="mx-auto max-w-3xl space-y-6 p-4 md:p-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Import stock from a photo</h1>
        <p className="mt-1 text-sm text-muted-foreground">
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

      <div className="rounded-xl border bg-card p-5">
        {previewUrl ? (
          <div className="space-y-4">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={previewUrl}
              alt="Selected stock record"
              className="mx-auto max-h-80 rounded-lg border object-contain"
            />
            <p className="truncate text-center text-sm text-muted-foreground">
              {fileName}
            </p>
          </div>
        ) : (
          <div className="flex min-h-56 flex-col items-center justify-center gap-3 text-center">
            <div className="rounded-full bg-muted p-4">
              <ImageIcon className="size-8 text-muted-foreground" />
            </div>
            <p className="font-medium">Add a stock record photo</p>
            <p className="text-sm text-muted-foreground">
              JPEG, PNG or WebP, up to 5 MB
            </p>
          </div>
        )}

        {error && (
          <p className="mt-4 rounded-lg bg-destructive/10 p-3 text-sm text-destructive" role="alert">
            {error}
          </p>
        )}

        <div className="mt-5 flex flex-col gap-2 sm:flex-row">
          <Button type="button" variant="outline" onClick={() => inputRef.current?.click()}>
            <Camera className="size-4" />
            Take or choose photo
          </Button>
          {previewUrl && (
            <Button type="button" disabled={isReading} onClick={processPhoto}>
              {isReading ? (
                <LoaderCircle className="size-4 animate-spin" />
              ) : null}
              {isReading ? "Reading your photo..." : "Continue to review"}
            </Button>
          )}
        </div>
      </div>

      <div className="flex items-center justify-between gap-4 rounded-xl border p-4">
        <div>
          <p className="font-medium">AI unavailable?</p>
          <p className="text-sm text-muted-foreground">Enter the stock rows manually.</p>
        </div>
        <Button type="button" variant="ghost" onClick={openReview}>
          <PencilLine className="size-4" />
          Enter manually
        </Button>
      </div>
    </div>
  );
}
