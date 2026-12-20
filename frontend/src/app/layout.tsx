import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import "./globals.css";
import { Providers } from "./providers";

export const metadata: Metadata = {
  title: "Warka Stocks",
  description: "Stock, sales and purchasing for Addis Ababa retailers",
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [{ url: "/icons/warka-logo.png", type: "image/png" }],
    shortcut: [{ url: "/icons/warka-logo.png", type: "image/png" }],
    apple: [{ url: "/icons/warka-logo.png", type: "image/png" }],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Warka Stocks",
  },
};

export const viewport: Viewport = {
  themeColor: "#0b5d3f",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased">
        <Providers>
          {/* needed because pages read the session cookie */}
          <Suspense fallback={null}>{children}</Suspense>
        </Providers>
      </body>
    </html>
  );
}
