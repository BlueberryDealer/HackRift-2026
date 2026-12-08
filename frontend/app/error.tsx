"use client";

// Error boundary for every page under the root layout: if a page throws while rendering, the student
// sees this (with the header and footer still there) instead of a blank screen, and can try again.
import Link from "next/link";
import { useEffect } from "react";

export default function PageError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error("page error", error.digest ?? "", error);
  }, [error]);
  return (
    <div className="mx-auto max-w-2xl px-4 py-16 space-y-4" role="alert">
      <h1 className="font-serif text-3xl">Something went wrong on this page</h1>
      <p className="text-muted">
        Sorry about that. Your answers are still saved in this tab, so you can try again or go back to the form.
      </p>
      <div className="flex flex-wrap gap-3 text-sm">
        <button type="button" onClick={reset} className="rounded-full bg-brand text-brand-ink px-5 py-2.5 font-medium">
          Try again
        </button>
        <Link href="/check" className="rounded-full border border-line px-5 py-2.5 font-medium hover:bg-surface-2">
          Back to the form
        </Link>
        <Link href="/awards" className="rounded-full border border-line px-5 py-2.5 font-medium hover:bg-surface-2">
          Browse all awards
        </Link>
      </div>
    </div>
  );
}
