import Link from "next/link";

// Shown for any unknown URL, including /awards/<an id we don't have>.
export default function NotFound() {
  return (
    <div className="site-wrap py-16">
    <div className="max-w-2xl space-y-4">
      <h1 className="font-serif text-3xl">We couldn&apos;t find that page</h1>
      <p className="text-muted">
        The link may be old, or the award may have been removed from our list. You can search every award we have, or
        check which ones you qualify for.
      </p>
      <div className="flex flex-wrap gap-3 text-sm">
        <Link href="/awards" className="rounded-full bg-brand text-brand-ink px-5 py-2.5 font-medium">
          Browse all awards
        </Link>
        <Link href="/check" className="rounded-full border border-line px-5 py-2.5 font-medium hover:bg-surface-2">
          Check my eligibility
        </Link>
      </div>
    </div>
    </div>
  );
}
