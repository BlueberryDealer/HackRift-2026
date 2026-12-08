import type { Metadata } from "next";
import localFont from "next/font/local";
import Link from "next/link";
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
        <header className="border-b border-line bg-bg sticky top-0 z-10 print:hidden">
          <div className="mx-auto max-w-6xl px-4 h-16 flex items-center justify-between">
            {/* a plain <a>: "/" is the static landing page, outside the Next router */}
            <a href="/" className="flex items-center gap-2.5 font-serif text-xl tracking-[-0.03em] text-ink">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/brand/scholaria-icon.png" alt="" width={32} height={32} className="size-8" />
              Scholaria
            </a>
            <nav className="flex items-center gap-3 text-sm sm:gap-5">
              <a href="/#how" className="text-muted hover:text-ink hidden sm:inline">How it works</a>
              <a href="/#faq" className="text-muted hover:text-ink hidden sm:inline">FAQ</a>
              <Link href="/awards" className="text-muted hover:text-ink whitespace-nowrap">
                <span className="sm:hidden">Awards</span>
                <span className="hidden sm:inline">Browse awards</span>
              </Link>
              <Link href="/chat" className="text-muted hover:text-ink whitespace-nowrap">
                <span className="sm:hidden">Chat</span>
                <span className="hidden sm:inline">Ask Scholaria</span>
              </Link>
              <Link href="/check" className="rounded-full bg-brand text-brand-ink px-3 py-2 font-medium whitespace-nowrap transition hover:-translate-y-px sm:px-4">
                <span className="sm:hidden">Check</span>
                <span className="hidden sm:inline">Check my eligibility</span>
              </Link>
            </nav>
          </div>
        </header>
        <main className="flex-1">{children}</main>
        <footer className="bg-[#232323] text-[#a4a4a4] text-xs print:hidden">
          <div className="mx-auto max-w-6xl px-4 py-8 space-y-1">
            <p>
              Scholaria checks your answers against each award&apos;s published criteria. The award provider makes the
              final decision, so always check the official page before you apply.
            </p>
            <p>Award information from official university and government pages, updated December 2026.</p>
            <p>Scholaria is a student project, not affiliated with any university or MOE.</p>
          </div>
        </footer>
      </body>
    </html>
  );
}
