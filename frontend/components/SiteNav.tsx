"use client";

// The site's one navbar. It copies the landing page's header (public/home.html, `.nav.nav--centre` in
// public/assets/system.css) so the bar doesn't change when you move from the landing page into the app:
// same container (1280px, 24/48/80px gutters), height (56/72px), logo, words, order and pill button.
// Under 1024px the words move into a full-screen menu, as on the landing page.
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

const LINKS = [
  { href: "/awards", label: "Browse awards", next: true },
  { href: "/#how", label: "How it works", next: false },
  { href: "/#faq", label: "Questions", next: false },
];

const WRAP = "site-wrap";

function Chevron() {
  return (
    <svg viewBox="0 0 12 12" aria-hidden="true" className="size-3 -mr-0.5 transition-transform group-hover:translate-x-[3px]">
      <path d="M4.5 2.5 8 6l-3.5 3.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function SiteNav() {
  const path = usePathname();
  const [open, setOpen] = useState(false);

  // Close on navigation, and on Escape; lock the page behind the open menu.
  useEffect(() => setOpen(false), [path]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open]);

  const current = (href: string) => (href === "/awards" && path.startsWith("/awards") ? "page" : undefined);
  const word =
    "relative inline-flex h-9 items-center whitespace-nowrap px-3 text-[15px] font-medium text-ink lg:px-2 xl:px-3 " +
    "before:absolute before:inset-x-3 before:-bottom-0.5 before:h-0.5 before:rounded-full before:bg-current before:origin-right before:scale-x-0 before:transition-transform " +
    "hover:before:origin-left hover:before:scale-x-100 focus-visible:before:origin-left focus-visible:before:scale-x-100 lg:before:inset-x-2 xl:before:inset-x-3 " +
    "aria-[current=page]:after:absolute aria-[current=page]:after:inset-x-3 aria-[current=page]:after:-bottom-0.5 aria-[current=page]:after:h-0.5 aria-[current=page]:after:rounded-full aria-[current=page]:after:bg-current lg:aria-[current=page]:after:inset-x-2 xl:aria-[current=page]:after:inset-x-3";
  const button =
    "group inline-flex h-11 items-center gap-2 whitespace-nowrap rounded-full bg-brand px-3 text-sm font-medium text-brand-ink transition hover:-translate-y-px hover:bg-[#3a3a3a] active:translate-y-0 sm:px-6 sm:text-[15px]";

  return (
    <header className="sticky top-0 z-50 h-14 border-b border-line bg-bg sm:h-[72px] print:hidden">
      <div className={`${WRAP} flex h-full items-center gap-2 sm:gap-3 lg:grid lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] lg:gap-6`}>
        {/* a plain <a>: "/" is the static landing page, outside the Next router */}
        <a href="/" className="inline-flex flex-none items-center justify-self-start gap-1.5 whitespace-nowrap leading-none text-[clamp(16px,4.6vw,20px)] font-medium tracking-[-0.02em] text-ink sm:gap-2 sm:text-[22px]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/scholaria-icon.png" alt="" width={24} height={24} className="h-6 w-auto" />
          Scholaria
        </a>

        <nav aria-label="Main" className="hidden lg:flex lg:items-center lg:gap-1">
          {LINKS.map((l) =>
            l.next ? (
              <Link key={l.href} href={l.href} aria-current={current(l.href)} className={word}>
                {l.label}
              </Link>
            ) : (
              <a key={l.href} href={l.href} className={word}>
                {l.label}
              </a>
            ),
          )}
        </nav>

        <div className="ml-auto flex items-center gap-3 lg:ml-0 lg:justify-self-end">
          <Link href="/check" className={`${button} max-[359px]:hidden`}>
            Check my eligibility
            <Chevron />
          </Link>
          <button
            type="button"
            aria-expanded={open}
            aria-controls="site-menu"
            aria-label="Menu"
            onClick={() => setOpen((o) => !o)}
            className="inline-grid size-11 flex-none place-items-center rounded-full border border-[color-mix(in_oklab,var(--ink)_20%,transparent)] text-ink lg:hidden"
          >
            <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
              <path d={open ? "M4 4l10 10M14 4 4 14" : "M2 5h14M2 13h14"} stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
            </svg>
          </button>
        </div>
      </div>

      {open && (
        <div id="site-menu" className="fixed inset-x-0 bottom-0 top-14 z-50 flex flex-col bg-bg sm:top-[72px] lg:hidden">
          <nav aria-label="Main" className={`${WRAP} flex-1 overflow-y-auto py-4`}>
            {LINKS.map((l) => {
              const cls = "flex h-14 items-center border-b border-line text-xl font-medium text-ink";
              return l.next ? (
                <Link key={l.href} href={l.href} aria-current={current(l.href)} className={cls}>
                  {l.label}
                </Link>
              ) : (
                <a key={l.href} href={l.href} className={cls} onClick={() => setOpen(false)}>
                  {l.label}
                </a>
              );
            })}
          </nav>
          <div className="border-t border-line bg-bg py-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
            <div className={WRAP}>
              <Link href="/check" className={`${button} h-12 w-full justify-center text-base`}>
                Check my eligibility
                <Chevron />
              </Link>
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
