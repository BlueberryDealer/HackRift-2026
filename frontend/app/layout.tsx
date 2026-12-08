import type { Metadata } from "next";
import { Manrope, JetBrains_Mono } from "next/font/google";
import Link from "next/link";
import "./globals.css";

// Type dealt by taste-skill for the landing page (public/home.html): Manrope / JetBrains Mono.
const text = Manrope({ variable: "--font-text-face", subsets: ["latin"] });
const mono = JetBrains_Mono({ variable: "--font-mono-face", subsets: ["latin"], weight: ["400", "500"] });

export const metadata: Metadata = {
  title: "Scholaria: financial aid checker for Singapore university students",
  description: "Find the scholarships, bursaries and grants you qualify for across Singapore's autonomous universities.",
  icons: { icon: "/favicon.svg" },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className={`${text.variable} ${mono.variable} font-sans antialiased min-h-screen flex flex-col`}>
        <header className="border-b border-line bg-bg sticky top-0 z-10 print:hidden">
          <div className="mx-auto max-w-5xl px-4 h-16 flex items-center justify-between">
            {/* a plain <a>: "/" is the static landing page, outside the Next router */}
            <a href="/" className="flex items-center gap-2.5 font-serif text-xl tracking-[-0.03em] text-ink">
              <span aria-hidden className="grid gap-[3px] w-5">
                <i className="block h-[5px] rounded-full bg-ink" />
                <i className="block h-[5px] rounded-full bg-ink/60" />
                <i className="block h-[5px] rounded-full bg-ink/30" />
              </span>
              Scholaria
            </a>
            <nav className="flex items-center gap-3 text-sm sm:gap-5">
              <a href="/#how" className="text-muted hover:text-ink hidden sm:inline">How it works</a>
              <a href="/#faq" className="text-muted hover:text-ink hidden sm:inline">Questions</a>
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
          <div className="mx-auto max-w-5xl px-4 py-8 space-y-1">
            <p>
              Scholaria shows whether you <em>likely</em> meet an award&apos;s published criteria. The award provider makes
              the final decision. Always check the official page.
            </p>
            <p>Data collected 8 Oct to 7 Dec 2026 from official university and agency pages; some records are still being checked by our team.</p>
            <p>Scholaria is a student project, not affiliated with any university or MOE.</p>
          </div>
        </footer>
      </body>
    </html>
  );
}
