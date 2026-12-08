import type { Metadata } from "next";
import Link from "next/link";
import { getAwards } from "@/lib/awards";
import { AwardBrowser, type BrowseAward } from "./AwardBrowser";

export const metadata: Metadata = {
  title: "Browse all awards · Scholaria",
  description: "Search every scholarship, bursary and grant across Singapore's autonomous universities.",
};

// Public list of every award. No student details: search and filters stay in the browser.
export default async function AwardsPage({ searchParams }: { searchParams: Promise<{ q?: string | string[] }> }) {
  const { q } = await searchParams;
  const query = typeof q === "string" ? q.slice(0, 200) : ""; // ?q=a&q=b arrives as an array
  const awards: BrowseAward[] = getAwards().map((a) => ({
    id: a.id,
    name: a.name,
    provider: a.provider,
    institution: a.institution,
    institutions: a.institutions,
    type: a.type,
    amount: a.amount,
    application_deadline: a.application_deadline,
    bond_years: a.bond_years,
    warnings: a.warnings,
    // Extra words to search on: who it's for and what it asks.
    keywords: [...(a.programmes ?? []), ...(a.course_clusters ?? []), ...(a.merit_requirements ?? []), ...(a.race ?? [])]
      .join(" ")
      .toLowerCase(),
  }));
  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:py-14 space-y-8">
      <div className="space-y-3">
        <p className="font-mono text-xs uppercase tracking-wide text-muted">Scholaria · every award we track</p>
        <h1 className="font-serif text-4xl sm:text-5xl">Browse scholarships, bursaries and grants</h1>
        <p className="max-w-2xl text-muted">
          All {awards.length} awards across NUS, NTU, SMU, SIT, SUTD, SUSS and national schemes, each linked to its
          official page. No sign-up and no personal details.{" "}
          <Link href="/check" className="font-medium text-ink underline underline-offset-4">
            Want to know which ones you qualify for? Check my eligibility →
          </Link>
        </p>
      </div>
      <AwardBrowser awards={awards} initialQuery={query} />
    </div>
  );
}
