
"use client";

import { useRef, useState } from "react";

export function StockImportClient() {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [photo, setPhoto] = useState<string | null>(null);
  const [fileName, setFileName] = useState("");
  const [isReading, setIsReading] = useState(false);
  const [error, setError] = useState("");

  function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];

    if (!file) return;

    setError("");

    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setError("Please choose a JPEG, PNG, or WebP image.");
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setError("Image must be 5 MB or smaller.");
      return;
    }

    if (photo) URL.revokeObjectURL(photo);

    setPhoto(URL.createObjectURL(file));
    setFileName(file.name);
    setIsReading(false);
  }

  function handleReadPhoto() {
    if (!photo) return;

    setIsReading(true);

    // Temporary simulation. Real AI processing comes with the backend.
    setTimeout(() => setIsReading(false), 2000);
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Import stock from a photo</h1>
        <p className="mt-2 text-sm text-gray-500">
          Take a photo of a stock record or choose one from your device.
        </p>
      </div>

      <div className="rounded-xl border border-dashed border-gray-300 p-8 text-center">
        <div className="mb-4 text-4xl">📷</div>

        <h2 className="font-medium">Upload a stock photo</h2>
        <p className="mt-2 text-sm text-gray-500">
          JPEG, PNG or WebP · Maximum 5 MB
        </p>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          capture="environment"
          onChange={handleFileChange}
          className="hidden"
        />

        <button
          onClick={() => fileInputRef.current?.click()}
          className="mt-5 rounded-lg bg-blue-600 px-5 py-2 text-white hover:bg-blue-700"
        >
          Choose or take photo
        </button>
      </div>

      {error && (
        <p className="text-sm text-red-600">{error}</p>
      )}

      {photo && (
        <div className="space-y-4 rounded-xl border p-5">
          <h2 className="font-medium">Photo preview</h2>

          <img
            src={photo}
            alt="Selected stock record"
            className="max-h-80 w-full rounded-lg object-contain"
          />

          <p className="text-sm text-gray-500">{fileName}</p>

          <button
            onClick={handleReadPhoto}
            disabled={isReading}
            className="rounded-lg bg-blue-600 px-5 py-2 text-white disabled:opacity-50"
          >
            {isReading ? "Reading your photo..." : "Read photo"}
          </button>

          {isReading && (
            <p className="text-sm text-blue-600">
              Reading your photo. Please wait...
            </p>
          )}
        </div>
      )}

      <div className="rounded-xl bg-gray-50 p-5">
        <h2 className="font-medium">Enter products manually</h2>
        <p className="mt-1 text-sm text-gray-500">
          You can enter stock information manually if photo reading is
          unavailable.
        </p>

        <p className="mt-3 text-sm text-gray-400">
          Manual entry form will be added in the next step.
        </p>
      </div>
    </div>
  );
}
