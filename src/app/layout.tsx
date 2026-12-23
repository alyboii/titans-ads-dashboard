import type { Metadata } from "next";
import localFont from "next/font/local";
import { Slab } from "@/components/slab";
import "./globals.css";

// Self-hosted, so neither the build nor the browser has to call Google.
const lato = localFont({
  variable: "--font-lato",
  src: [
    { path: "../fonts/lato-latin-400-normal.woff2", weight: "400" },
    { path: "../fonts/lato-latin-700-normal.woff2", weight: "700" },
    { path: "../fonts/lato-latin-900-normal.woff2", weight: "900" },
  ],
});

// Only used for letters the first file lacks, such as ş, ğ or ł in campaign names.
const latoExt = localFont({
  variable: "--font-lato-ext",
  preload: false,
  adjustFontFallback: false,
  src: [
    { path: "../fonts/lato-latin-ext-400-normal.woff2", weight: "400" },
    { path: "../fonts/lato-latin-ext-700-normal.woff2", weight: "700" },
    { path: "../fonts/lato-latin-ext-900-normal.woff2", weight: "900" },
  ],
});

export const metadata: Metadata = {
  title: { default: "Titans Media ads dashboard", template: "%s | Titans Media" },
  description: "Read-only view of Meta ad performance across businesses and ad accounts.",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${lato.variable} ${latoExt.variable}`}>
      <body className="font-sans">
        <Slab />
        {children}
      </body>
    </html>
  );
}
