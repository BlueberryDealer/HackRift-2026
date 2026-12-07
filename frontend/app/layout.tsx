import type { Metadata } from "next";
import { Inter, Fraunces } from "next/font/google";
import Link from "next/link";
import "./globals.css";

const sans = Inter({ variable: "--font-sans-face", subsets: ["latin"] });
const serif = Fraunces({ variable: "--font-serif-face", subsets: ["latin"], weight: ["600", "700"] });

export const metadata: Metadata = {
  title: "Scholaria",
  description: "Find the scholarships, bursaries and grants you actually qualify for, across Singapore's autonomous universities.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className={`${sans.variable} ${serif.variable} font-sans antialiased min-h-screen flex flex-col`}>
        <header className="border-b border-line bg-surface/80 backdrop-blur sticky top-0 z-10">
          <div className="mx-auto max-w-5xl px-4 h-14 flex items-center justify-between">
            <Link href="/" className="flex items-center gap-2 font-serif text-xl font-bold text-ink">
              <span aria-hidden className="inline-grid place-items-center size-7 rounded-md bg-brand text-brand-ink text-sm">
                S
              </span>
              Scholaria
            </Link>
            <span className="text-xs text-muted hidden sm:block">Draft preview · sample data</span>
          </div>
        </header>
        <main className="flex-1">{children}</main>
        <footer className="border-t border-line text-xs text-muted">
          <div className="mx-auto max-w-5xl px-4 py-6 space-y-1">
            <p>
              Scholaria shows whether you <em>likely</em> meet an award&apos;s published criteria. The award provider makes
              the final decision. Always check the official page.
            </p>
            <p>Data collected 7 Dec 2026 from official university and agency pages; all records are still under review.</p>
          </div>
        </footer>
      </body>
    </html>
  );
}
