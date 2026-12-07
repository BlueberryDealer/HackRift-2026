import { ProfileForm } from "@/components/ProfileForm";
import { getAwards } from "@/lib/awards";

export default function Home() {
  const count = getAwards().length;
  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:py-14 grid gap-10 lg:grid-cols-[1fr_1.2fr] lg:items-start">
      <section className="space-y-6 lg:sticky lg:top-24">
        <p className="text-sm font-medium text-accent tracking-wide uppercase">NUS · NTU · SMU · SUTD · SIT · SUSS</p>
        <h1 className="font-serif text-4xl sm:text-5xl font-bold leading-tight">
          Find the aid you actually qualify for.
        </h1>
        <p className="text-lg text-muted">
          Scholarships, bursaries and grants are scattered across dozens of pages. Answer a few questions and Scholaria
          checks the published criteria for you, ranks your top 5, and shows exactly why, with a link to the official
          source.
        </p>
        <ul className="space-y-3 text-sm">
          {[
            ["Honest results", "Each award is marked likely meets, needs more info, or doesn't meet. Unknown is never shown as eligible."],
            ["Explained, with sources", "Every result quotes the source page and flags bonds, closed windows and outdated dates."],
            ["Private by design", "No sign-up, no NRIC, no payslips. Your answers aren't stored."],
          ].map(([t, d]) => (
            <li key={t} className="flex gap-3">
              <span aria-hidden className="mt-0.5 text-ok">●</span>
              <span>
                <strong>{t}.</strong> <span className="text-muted">{d}</span>
              </span>
            </li>
          ))}
        </ul>
        <p className="text-xs text-muted">Draft preview with {count} sample awards. The full dataset is being loaded.</p>
      </section>
      <ProfileForm />
    </div>
  );
}
