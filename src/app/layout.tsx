import { BRAND } from "@/lib/brand";
import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { Toaster } from "sonner";
import { Suspense } from "react";
import { Motion } from "@/components/motion";
import { EmailLink } from "@/components/site/email-link";
import { PageProgress } from "@/components/progress";
import "./globals.css";

/** Heading typeface. */
const jost = localFont({
  src: "../fonts/jost-latin-wght-normal.woff2",
  weight: "100 900",
  variable: "--font-jost",
  display: "swap",
});
/** Body typeface. */
const plex = localFont({
  src: [
    { path: "../fonts/ibm-plex-sans-latin-400-normal.woff2", weight: "400" },
    { path: "../fonts/ibm-plex-sans-latin-500-normal.woff2", weight: "500" },
    { path: "../fonts/ibm-plex-sans-latin-600-normal.woff2", weight: "600" },
  ],
  variable: "--font-plex",
  display: "swap",
});

export const metadata: Metadata = {
  title: { default: `${BRAND}: Design. Print. Deliver.`, template: `%s | ${BRAND}` },
  description:
    "Configure, design and order labels, race numbers, MTB boards, stamps, trophies and laser-cut work, with an instant price and a proof before anything is printed.",
};
export const viewport: Viewport = { themeColor: "#101820" };

/** Outer HTML of every page: fonts, skip link, motion settings and pop-up messages. */
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${jost.variable} ${plex.variable}`}>
      <body>
        <a
          href="#main"
          className="sr-only z-50 bg-copper px-4 py-2 font-medium text-ink focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
        >
          Skip to content
        </a>
        <Suspense>
          <PageProgress />
        </Suspense>
        <EmailLink />
        <Motion>{children}</Motion>
        <Toaster
          position="bottom-right"
          toastOptions={{
            classNames: {
              toast: "!rounded-[3px] !border-line !font-body !text-ink !shadow-lift",
              error: "!bg-bad-soft !border-bad/40",
            },
          }}
        />
      </body>
    </html>
  );
}
