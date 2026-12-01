import type { Metadata, Viewport } from "next";
import { IBM_Plex_Mono, Inter, Space_Grotesk } from "next/font/google";
import "./globals.css";
import Overlay from "@/components/overlay/Overlay";
import { READ_BOOT } from "@/lib/reading";

/* Self-hosted at build time by next/font: no request to Google at runtime, no render-blocking stylesheet,
   and size-adjusted fallbacks so text doesn't jump when the fonts arrive. */
const display = Space_Grotesk({ subsets: ["latin"], variable: "--font-display", display: "swap" });
const body = Inter({ subsets: ["latin"], variable: "--font-body", display: "swap" });
const mono = IBM_Plex_Mono({ subsets: ["latin"], weight: ["400", "500"], variable: "--font-mono", display: "swap" });

export const metadata: Metadata = {
  // absolute URLs for link previews; set NEXT_PUBLIC_SITE_URL to the live address at deploy (same as the RSS feed)
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"),
  title: "Build. Break. Understand.",
  description: "An independent engineering journey: build things worth understanding, break things worth questioning, understand things worth sharing.",
  openGraph: { siteName: "Build Break Understand", type: "website" },
  twitter: { card: "summary_large_image" },
  alternates: { types: { "application/rss+xml": [{ url: "/feed.xml", title: "BBU: projects, research and journal" }] } },
};

export const viewport: Viewport = {
  themeColor: "#111315",
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // suppressHydrationWarning: READ_BOOT may add "reading" to this element's classes before React hydrates
    <html lang="en" className={`${display.variable} ${body.variable} ${mono.variable}`} suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: READ_BOOT }} /></head>
      <body>{children}<Overlay /></body>
    </html>
  );
}
