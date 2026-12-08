import { ProfileForm } from "@/components/ProfileForm";
import { getAwards } from "@/lib/awards";

export default function CheckPage() {
  const count = getAwards().length;
  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:py-14 grid gap-10 lg:grid-cols-[1fr_1.2fr] lg:items-start">
      <section className="space-y-6 lg:sticky lg:top-24">
        <p className="font-mono text-xs text-muted tracking-wide uppercase">NUS · NTU · SMU · SUTD · SIT · SUSS</p>
        <h1 className="font-serif text-4xl sm:text-5xl leading-[1.05] tracking-[-0.03em]">
          Check your eligibility
        </h1>
        <p className="text-lg text-muted">
          Scholarships, bursaries and grants are scattered across dozens of pages. Answer a few questions and Scholaria
          checks the published criteria for you and shows your best matches, with what to check and how to apply.
        </p>
        <ul className="space-y-3 text-sm">
          {[
            ["Honest results", "Each award is marked likely eligible or a possible match, with what to check. We never guess that you qualify."],
            ["From the official pages", "Every award links to its official page and flags bonds and deadlines."],
            ["Private", "No sign-up, no NRIC, no payslips. Your answers aren't stored."],
          ].map(([t, d]) => (
            <li key={t} className="flex gap-3">
              <span aria-hidden className="mt-0.5 text-ok">●</span>
              <span>
                <strong>{t}.</strong> <span className="text-muted">{d}</span>
              </span>
            </li>
          ))}
        </ul>
        <p className="text-xs text-muted">{count} awards from 6 universities and national schemes.</p>
      </section>
      <ProfileForm />
    </div>
  );
}
