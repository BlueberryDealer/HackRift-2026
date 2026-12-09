import type { Metadata } from "next";
import localFont from "next/font/local";
import { ChatWidget } from "@/components/ChatWidget";
import { HideOnEmbed } from "@/components/HideOnEmbed";
import { SiteNav } from "@/components/SiteNav";
import { CHAT_ENABLED } from "@/lib/features";
import "./globals.css";

// Manrope / JetBrains Mono, the landing page's type (public/home.html). Self-hosted (latin, variable weight,
// SIL OFL, see app/fonts) so `next build` never downloads from Google Fonts: that download made CI fail at random.
const text = localFont({
  src: "./fonts/manrope-latin-wght.woff2",
  variable: "--font-text-face",
  weight: "200 800",
  display: "swap",
  fallback: ["system-ui", "Segoe UI", "Helvetica", "Arial", "sans-serif"],
});
const mono = localFont({
  src: "./fonts/jetbrains-mono-latin-wght.woff2",
  variable: "--font-mono-face",
  weight: "100 800",
  display: "swap",
  fallback: ["ui-monospace", "SFMono-Regular", "Menlo", "monospace"],
});

export const metadata: Metadata = {
  title: "Scholaria: financial aid checker for Singapore university students",
  description: "Find the scholarships, bursaries and grants you qualify for across Singapore's autonomous universities.",
  icons: { icon: [{ url: "/favicon.png", type: "image/png" }, { url: "/favicon.svg", type: "image/svg+xml" }], apple: "/apple-touch-icon.png" },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className={`${text.variable} ${mono.variable} font-sans antialiased min-h-screen flex flex-col`}>
        <HideOnEmbed>
          <SiteNav />
        </HideOnEmbed>
        <main className="flex-1">{children}</main>
        <HideOnEmbed>
          <footer className="bg-[#232323] text-[#a4a4a4] text-xs print:hidden">
            <div className="site-wrap py-8 space-y-1">
              <p>
                Scholaria checks your answers against each award&apos;s published criteria. The award provider makes the
                final decision, so always check the official page before you apply.
              </p>
              <p>Award information from official university and government pages, updated December 2026.</p>
              <p>Scholaria is a student project, not affiliated with any university or MOE.</p>
            </div>
          </footer>
          {CHAT_ENABLED && <ChatWidget />}
        </HideOnEmbed>
      </body>
    </html>
  );
}
