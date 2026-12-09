// "Save my plan": a print-only summary of the results (the browser's print dialog saves it as a PDF).
// It never shows the raw household income, and nothing is sent or stored.
import { deadlineState, documentsFor, formatAmount, institutionLabel, STATUS_TEXT } from "@/lib/format";
import { plainMissing } from "@/lib/plain";
import { RESULT_TABS, tabOf, type MatchResponse, type StudentProfile } from "@/lib/types";

const sgd = (n: number) => `S$${n.toLocaleString("en-SG", { maximumFractionDigits: 0 })}`;

export function PrintPlan({ data, profile }: { data: MatchResponse; profile: StudentProfile }) {
  const today = new Date().toLocaleDateString("en-SG", { day: "numeric", month: "long", year: "numeric" });
  const tabs = RESULT_TABS.map((t) => ({
    label: t.label,
    top: data.results.filter((r) => tabOf(data.awards[r.award_id].type) === t.key).slice(0, 5),
  }));
  const docs = [
    ...new Set(tabs.flatMap((t) => t.top.flatMap((r) => documentsFor(data.awards[r.award_id]).docs))),
  ];
  const tier = data.moe_tier?.government_bursaries === false ? null : data.moe_tier; // HECB/HEB: citizens only
  return (
    <div className="hidden print:block text-[11pt] leading-snug text-black">
      <header className="mb-4 border-b border-black pb-2">
        <h1 className="text-2xl font-semibold">My Scholaria plan</h1>
        <p>
          {[profile.university, profile.study_year && `Year ${profile.study_year}`, profile.citizenship, profile.programme]
            .filter(Boolean)
            .join(" · ")}
        </p>
        <p>
          Household income per person: {data.pci_monthly_sgd != null ? `${sgd(data.pci_monthly_sgd)} a month` : "not given"}
          {tier?.eligible && tier.tier ? ` · MOE bursary Tier ${tier.tier}` : ""} · Made on {today}
        </p>
      </header>

      {tabs.map((t) => (
        <section key={t.label} className="mb-4">
          <h2 className="mb-1 text-lg font-semibold">Top {t.top.length} {t.label.toLowerCase()}</h2>
          {t.top.length === 0 && <p>None matched.</p>}
          <ol className="space-y-2">
            {t.top.map((r, i) => {
              const a = data.awards[r.award_id];
              const d = deadlineState(a);
              return (
                <li key={r.award_id} className="break-inside-avoid">
                  <p className="font-semibold">
                    {i + 1}. {a.name}
                  </p>
                  <p>
                    {institutionLabel(a)}
                    {a.provider ? ` · ${a.provider}` : ""} · {STATUS_TEXT[r.status]} · {formatAmount(a)} · {d.label}
                    {a.bond_years ? ` · ${a.bond_years}-year bond` : ""}
                  </p>
                  {r.status === "needs_info" && r.missing.length > 0 && (
                    <p>Check before applying: {r.missing.slice(0, 2).map(plainMissing).join("; ")}</p>
                  )}
                  <p className="break-all text-[9pt]">Official page: {a.source_url}</p>
                </li>
              );
            })}
          </ol>
        </section>
      ))}

      <section className="mb-4 break-inside-avoid">
        <h2 className="mb-1 text-lg font-semibold">Documents to prepare</h2>
        <ul className="list-none space-y-0.5">
          {docs.map((doc) => (
            <li key={doc}>☐ {doc}</li>
          ))}
        </ul>
      </section>

      <p className="border-t border-black pt-2 text-[9pt]">
        Scholaria shows whether you likely meet each award&apos;s published criteria; the award provider makes the final
        decision. Some awards can&apos;t be combined with others. This plan was made in your browser and nothing was saved.
        Scholaria is a student project, not affiliated with any university or MOE.
      </p>
    </div>
  );
}
