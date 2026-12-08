"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { api, profileStore } from "@/lib/api";
import { computePci } from "@/lib/mockMatch";
import { gpaScale } from "@/lib/ranking";
import {
  CITIZENSHIPS,
  GENDERS,
  HOUSING_TYPES,
  NATIONALITIES,
  RACES,
  UNIVERSITIES,
  type Citizenship,
  type FormOptions,
  type Gender,
  type Nationality,
  type StudentProfile,
  type University,
} from "@/lib/types";

const EMPTY: StudentProfile = {
  university: null,
  programme: null,
  study_year: null,
  citizenship: null,
  enrolment_status: "full-time",
  monthly_household_income_sgd: null,
  household_size: null,
  first_degree: true,
  housing_type: null,
  race: null,
  nationality: null,
  gender: null,
  course_cluster: null,
  gpa: null,
  gpa_scale: null,
  highlights: null,
};

// Synthetic demo profile from the execution plan (never a real student). Shown only at /check?demo=1.
const DEMO: StudentProfile = {
  ...EMPTY,
  university: "SIT",
  study_year: 2,
  citizenship: "Singapore Citizen",
  monthly_household_income_sgd: 3600,
  household_size: 4,
};

const num = (v: string) => (v.trim() === "" ? null : Number(v));

function Label({ htmlFor, children, hint }: { htmlFor: string; children: React.ReactNode; hint?: string }) {
  return (
    <label htmlFor={htmlFor} className="block text-sm font-medium mb-1">
      {children}
      {hint && <span className="block text-xs font-normal text-muted">{hint}</span>}
    </label>
  );
}

export function ProfileForm() {
  const router = useRouter();
  const [demo, setDemo] = useState(false);
  const [p, setP] = useState<StudentProfile>(EMPTY);
  const [options, setOptions] = useState<FormOptions | null>(null);
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof StudentProfile>(k: K, v: StudentProfile[K]) => setP((s) => ({ ...s, [k]: v }));

  useEffect(() => {
    const saved = profileStore.load();
    if (saved) setP(saved);
    setDemo(new URLSearchParams(window.location.search).get("demo") === "1");
    api.options().then(setOptions).catch(() => setOptions(null));
  }, []);

  const pci = computePci(p);
  const programmes = useMemo(
    () => (p.university && options ? (options.programmes[p.university] ?? []) : []),
    [p.university, options],
  );

  // A saved programme that isn't in this university's list would sit in state while the select
  // shows "skip", and still be sent. Clear it once the list has loaded.
  useEffect(() => {
    if (options && p.programme && !programmes.includes(p.programme)) set("programme", null);
  }, [options, programmes, p.programme]);

  function fillDemo() {
    const swe = options?.programmes.SIT.find((x) => /software engineering/i.test(x)) ?? null;
    setP({ ...DEMO, programme: swe });
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    profileStore.save(p);
    router.push("/results");
  }

  return (
    <form onSubmit={submit} className="rounded-2xl border border-line bg-surface p-5 sm:p-6 shadow-sm space-y-5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-serif text-xl font-semibold">About you</h2>
        {demo && (
          <button type="button" onClick={fillDemo} className="text-xs text-brand hover:underline">
            Fill demo student
          </button>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <Label htmlFor="uni">University</Label>
          <select
            id="uni"
            className="field"
            value={p.university ?? ""}
            onChange={(e) => {
              set("university", (e.target.value || null) as University | null);
              set("programme", null);
              set("gpa_scale", null); // back to the new university's usual scale
            }}
          >
            <option value="">Select…</option>
            {UNIVERSITIES.map((u) => (
              <option key={u}>{u}</option>
            ))}
          </select>
        </div>

        <div>
          <Label htmlFor="year">Year of study</Label>
          <select
            id="year"
            className="field"
            value={p.study_year ?? ""}
            onChange={(e) => set("study_year", num(e.target.value))}
          >
            <option value="">Select…</option>
            {[1, 2, 3, 4, 5].map((y) => (
              <option key={y} value={y}>
                Year {y}
                {y === 1 ? " (incoming or current)" : ""}
              </option>
            ))}
          </select>
        </div>

        <div className="sm:col-span-2">
          <Label htmlFor="prog" hint="Not listed? Skip it. We'll tell you which awards need it.">
            Programme
          </Label>
          <select
            id="prog"
            className="field"
            value={p.programme ?? ""}
            disabled={!p.university}
            onChange={(e) => set("programme", e.target.value || null)}
          >
            <option value="">{p.university ? "My programme isn't listed / skip" : "Choose a university first"}</option>
            {programmes.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </div>

        <div>
          <Label htmlFor="cit">Citizenship</Label>
          <select
            id="cit"
            className="field"
            value={p.citizenship ?? ""}
            onChange={(e) => {
              const c = (e.target.value || null) as Citizenship | null;
              set("citizenship", c);
              if (c !== "International Student") set("nationality", null);
            }}
          >
            <option value="">Select…</option>
            {CITIZENSHIPS.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </div>

        {p.citizenship === "International Student" && (
          <div>
            <Label htmlFor="nat" hint="Some awards are only for certain nationalities or regions">
              Nationality
            </Label>
            <select
              id="nat"
              className="field"
              value={p.nationality ?? ""}
              onChange={(e) => set("nationality", (e.target.value || null) as Nationality | null)}
            >
              <option value="">Prefer not to say</option>
              {NATIONALITIES.map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          </div>
        )}

        <fieldset>
          <legend className="block text-sm font-medium mb-1">Study mode</legend>
          <div className="flex gap-2">
            {(["full-time", "part-time"] as const).map((m) => (
              <label
                key={m}
                className={`flex-1 cursor-pointer rounded-lg border px-3 py-2 text-sm text-center capitalize ${
                  p.enrolment_status === m ? "border-ink bg-accent font-medium" : "border-line"
                }`}
              >
                <input
                  type="radio"
                  name="mode"
                  className="sr-only"
                  checked={p.enrolment_status === m}
                  onChange={() => set("enrolment_status", m)}
                />
                {m}
              </label>
            ))}
          </div>
        </fieldset>

        <div>
          <Label htmlFor="gender" hint="Only used for awards limited to one gender">
            Gender
          </Label>
          <select
            id="gender"
            className="field"
            value={p.gender ?? ""}
            onChange={(e) => set("gender", (e.target.value || null) as Gender | null)}
          >
            <option value="">Prefer not to say</option>
            {GENDERS.map((g) => (
              <option key={g} value={g}>
                {g === "female" ? "Female" : "Male"}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="rounded-xl bg-surface-2 p-4 space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="inc" hint="Gross, before CPF, everyone in the household combined">
              Monthly household income (S$)
            </Label>
            <input
              id="inc"
              className="field"
              type="number"
              inputMode="numeric"
              min={0}
              placeholder="e.g. 3600"
              value={p.monthly_household_income_sgd ?? ""}
              onChange={(e) => set("monthly_household_income_sgd", num(e.target.value))}
            />
          </div>
          <div>
            <Label htmlFor="hh" hint="Everyone living with you, including you">
              Household size
            </Label>
            <input
              id="hh"
              className="field"
              type="number"
              inputMode="numeric"
              min={1}
              placeholder="e.g. 4"
              value={p.household_size ?? ""}
              onChange={(e) => set("household_size", num(e.target.value))}
            />
          </div>
        </div>
        <p className="text-sm" aria-live="polite">
          Per capita income (PCI):{" "}
          {pci != null ? (
            <strong>S${pci.toLocaleString("en-SG", { maximumFractionDigits: 0 })} / month</strong>
          ) : (
            <span className="text-muted">fill in both to calculate. You can skip this, but income-based awards will then show as &quot;possible match&quot;.</span>
          )}
        </p>
        <details className="rounded-lg border border-line bg-surface px-3 py-2 text-sm">
          <summary className="cursor-pointer font-medium text-brand">What counts as household income?</summary>
          <div className="mt-2 space-y-2 text-muted">
            <p>
              <span className="font-medium text-ink">Who:</span> everyone living in your home who earns money. Usually your
              parents, plus any working siblings or grandparents who live with you. Count yourself if you work.
            </p>
            <p>
              <span className="font-medium text-ink">Which number:</span> each person&apos;s gross monthly pay, the amount{" "}
              <em>before</em> CPF is taken off. On a payslip it&apos;s the &quot;gross pay&quot; line, not what reaches the
              bank. Add them all up.
            </p>
            <p>
              <span className="font-medium text-ink">Pay that changes month to month</span> (overtime, commission,
              self-employed, gig work): use a rough monthly average over the past year.
            </p>
            <p>
              <span className="font-medium text-ink">Household size:</span> everyone living with you, including you and
              people who don&apos;t earn anything.
            </p>
            <p>
              An estimate is fine here: we only use it to check awards, and it&apos;s never saved. When you apply, the
              university asks for documents and works out the exact figure under its own rules, so check edge cases
              (a parent living elsewhere, rental income) with its financial aid office.
            </p>
          </div>
        </details>
      </div>

      <details className="group">
        <summary className="cursor-pointer text-sm font-medium text-brand">More details (optional)</summary>
        <div className="grid gap-4 sm:grid-cols-3 mt-4">
          <div>
            <Label htmlFor="fd">First degree?</Label>
            <select
              id="fd"
              className="field"
              value={p.first_degree == null ? "" : String(p.first_degree)}
              onChange={(e) => set("first_degree", e.target.value === "" ? null : e.target.value === "true")}
            >
              <option value="true">Yes</option>
              <option value="false">No</option>
              <option value="">Prefer not to say</option>
            </select>
          </div>
          <div>
            <Label htmlFor="house">Housing type</Label>
            <select
              id="house"
              className="field"
              value={p.housing_type ?? ""}
              onChange={(e) => set("housing_type", e.target.value || null)}
            >
              <option value="">Skip</option>
              {HOUSING_TYPES.map((h) => (
                <option key={h}>{h}</option>
              ))}
            </select>
          </div>
          <div>
            <Label htmlFor="race" hint="Only used for community bursaries">
              Race
            </Label>
            <select id="race" className="field" value={p.race ?? ""} onChange={(e) => set("race", e.target.value || null)}>
              <option value="">Prefer not to say</option>
              {RACES.map((r) => (
                <option key={r}>{r}</option>
              ))}
            </select>
          </div>
          <div>
            <Label htmlFor="cluster" hint="Some SIT awards are for one cluster">
              Course cluster
            </Label>
            <select
              id="cluster"
              className="field"
              value={p.course_cluster ?? ""}
              onChange={(e) => set("course_cluster", e.target.value || null)}
            >
              <option value="">Skip</option>
              {(options?.course_clusters ?? []).map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-2">
            <Label htmlFor="gpa" hint="Skip if you're incoming">
              GPA
            </Label>
            {/* .field sets width: 100%, so the widths here are inline: the input fills, the picker stays narrow. */}
            <div className="flex gap-2">
              <input
                id="gpa"
                className="field"
                style={{ flex: "1 1 0%", minWidth: 0 }}
                type="number"
                inputMode="decimal"
                min={0}
                max={gpaScale(p)}
                step={0.01}
                placeholder={gpaScale(p) === 4 ? "e.g. 3.4" : "e.g. 4.2"}
                value={p.gpa ?? ""}
                onChange={(e) => set("gpa", num(e.target.value))}
              />
              <select
                aria-label="GPA scale"
                className="field"
                style={{ flex: "none", width: "6rem" }}
                value={String(gpaScale(p))}
                onChange={(e) => set("gpa_scale", Number(e.target.value))}
              >
                <option value="5">/ 5.00</option>
                <option value="4">/ 4.00</option>
              </select>
            </div>
          </div>
          <div className="sm:col-span-3">
            <Label
              htmlFor="highlights"
              hint="CCAs, leadership, volunteering, competitions. Helps us explain how you fit merit-based awards. Don't include your name or NRIC."
            >
              Anything else about you
            </Label>
            <textarea
              id="highlights"
              className="field min-h-20"
              maxLength={1000}
              placeholder="e.g. Vice-captain of the robotics CCA, 60 hours tutoring at a community centre"
              value={p.highlights ?? ""}
              onChange={(e) => set("highlights", e.target.value || null)}
            />
          </div>
        </div>
      </details>

      <div className="flex flex-col sm:flex-row sm:items-center gap-3 pt-1">
        <button
          type="submit"
          disabled={busy}
          className="shrink-0 whitespace-nowrap rounded-full bg-brand text-brand-ink px-6 py-3 font-medium transition hover:-translate-y-px active:translate-y-0 disabled:opacity-60"
        >
          {busy ? "Finding awards…" : "Show my matches"}
        </button>
        <p className="text-xs text-muted">No sign-up. Your answers stay in this browser tab and aren&apos;t saved.</p>
      </div>
    </form>
  );
}
