"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { BondBadge, DeadlineBadge, TypeBadge } from "@/components/Badges";
import { deadlineState, formatAmount, institutionLabel } from "@/lib/format";
import { yearlyAmount } from "@/lib/ranking";
import { UNIVERSITIES, type AwardRecord, type AwardType } from "@/lib/types";

export type BrowseAward = Pick<
  AwardRecord,
  | "id"
  | "name"
  | "provider"
  | "institution"
  | "institutions"
  | "type"
  | "amount"
  | "application_deadline"
  | "bond_years"
  | "warnings"
> & { keywords: string };

// The badges and formatters only read the fields above.
const asRecord = (a: BrowseAward) => a as unknown as AwardRecord;

const PAGE = 20;
const TYPES: { key: AwardType; label: string }[] = [
  { key: "bursary", label: "Bursaries" },
  { key: "scholarship", label: "Scholarships" },
  { key: "grant", label: "Grants" },
];
type Sort = "name" | "amount" | "deadline";

export function AwardBrowser({ awards, initialQuery }: { awards: BrowseAward[]; initialQuery: string }) {
  const [query, setQuery] = useState(initialQuery);
  const [uni, setUni] = useState<string>("all");
  const [types, setTypes] = useState<AwardType[]>([]);
  const [withAmount, setWithAmount] = useState(false);
  const [openOnly, setOpenOnly] = useState(false);
  const [noBond, setNoBond] = useState(false);
  const [sort, setSort] = useState<Sort>("amount");
  const [limit, setLimit] = useState(PAGE);

  const q = query.trim().toLowerCase();
  const shown = useMemo(() => {
    const words = q.split(/\s+/).filter(Boolean);
    const list = awards.filter((a) => {
      if (words.length) {
        const text = `${a.name} ${a.provider ?? ""} ${institutionLabel(asRecord(a))} ${a.type} ${a.keywords}`.toLowerCase();
        if (!words.every((w) => text.includes(w))) return false;
      }
      if (uni === "ANY" && a.institution !== "ANY") return false;
      if (uni !== "all" && uni !== "ANY") {
        const forUni = a.institution === uni || (a.institution === "ANY" && (!a.institutions || a.institutions.includes(uni as never)));
        if (!forUni) return false;
      }
      if (types.length && !types.includes(a.type)) return false;
      if (withAmount && a.amount?.value == null && a.amount?.basis !== "tuition_based") return false;
      if (openOnly && deadlineState(asRecord(a)).state !== "open") return false;
      if (noBond && a.bond_years) return false;
      return true;
    });
    const byName = (x: BrowseAward, y: BrowseAward) => x.name.localeCompare(y.name);
    if (sort === "amount")
      return list.sort((x, y) => (yearlyAmount(asRecord(y)) ?? -1) - (yearlyAmount(asRecord(x)) ?? -1) || byName(x, y));
    if (sort === "deadline")
      return list.sort(
        (x, y) =>
          (x.application_deadline ?? "9999").localeCompare(y.application_deadline ?? "9999") || byName(x, y),
      );
    return list.sort(byName);
  }, [awards, q, uni, types, withAmount, openOnly, noBond, sort]);

  const filtersOn = !!q || uni !== "all" || types.length > 0 || withAmount || openOnly || noBond;
  const reset = () => {
    setQuery("");
    setUni("all");
    setTypes([]);
    setWithAmount(false);
    setOpenOnly(false);
    setNoBond(false);
    setSort("amount");
    setLimit(PAGE);
  };
  const touch = <T,>(set: (v: T) => void) => (v: T) => {
    set(v);
    setLimit(PAGE);
  };

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-line bg-surface p-4 sm:p-5 space-y-4">
        <div className="grid gap-3 sm:grid-cols-[1fr_auto_auto]">
          <label className="block">
            <span className="sr-only">Search awards</span>
            <input
              type="search"
              className="field"
              placeholder="Search by name, provider, course… e.g. engineering, Kampung"
              value={query}
              onChange={(e) => touch(setQuery)(e.target.value)}
            />
          </label>
          <label className="block">
            <span className="sr-only">University</span>
            <select className="field" value={uni} onChange={(e) => touch(setUni)(e.target.value)}>
              <option value="all">All universities</option>
              {UNIVERSITIES.map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
              <option value="ANY">Open to all universities</option>
            </select>
          </label>
          <label className="block">
            <span className="sr-only">Sort by</span>
            <select className="field" value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
              <option value="amount">Sort: highest amount</option>
              <option value="name">Sort: A to Z</option>
              <option value="deadline">Sort: earliest deadline</option>
            </select>
          </label>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <div role="group" aria-label="Award type" className="flex flex-wrap gap-2">
            {TYPES.map((t) => {
              const on = types.includes(t.key);
              return (
                <button
                  key={t.key}
                  type="button"
                  aria-pressed={on}
                  onClick={() => touch(setTypes)(on ? types.filter((x) => x !== t.key) : [...types, t.key])}
                  className={`rounded-full border px-3 py-1.5 whitespace-nowrap ${
                    on ? "border-ink bg-accent font-medium" : "border-line hover:bg-surface-2"
                  }`}
                >
                  {t.label}
                </button>
              );
            })}
          </div>
          <span aria-hidden className="mx-1 hidden h-5 w-px bg-line sm:block" />
          {(
            [
              ["Amount published", withAmount, setWithAmount],
              ["Deadline still open", openOnly, setOpenOnly],
              ["No bond", noBond, setNoBond],
            ] as const
          ).map(([label, on, set]) => (
            <label key={label} className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-line px-3 py-1.5 hover:bg-surface-2">
              <input type="checkbox" checked={on} onChange={(e) => touch(set)(e.target.checked)} />
              {label}
            </label>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm" aria-live="polite">
        <p className="text-muted">
          Showing <strong className="text-ink">{Math.min(limit, shown.length)}</strong> of {shown.length}
          {filtersOn ? ` matching awards (${awards.length} in total)` : " awards"}
        </p>
        {filtersOn && (
          <button type="button" onClick={reset} className="font-medium underline underline-offset-4">
            Clear search and filters
          </button>
        )}
      </div>

      {shown.length === 0 ? (
        <p className="rounded-2xl border border-line bg-surface p-6 text-sm text-muted">
          No awards match. Try fewer words or clear a filter.
        </p>
      ) : (
        <ul className="space-y-3">
          {shown.slice(0, limit).map((a) => (
            <li key={a.id}>
              <Link
                href={`/awards/${encodeURIComponent(a.id)}`}
                className="block rounded-2xl border border-line bg-surface p-4 transition hover:-translate-y-px hover:border-ink sm:p-5"
              >
                <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0">
                    <h2 className="font-semibold leading-snug">{a.name}</h2>
                    <p className="text-sm text-muted">
                      {institutionLabel(asRecord(a))}
                      {a.provider ? ` · ${a.provider}` : ""}
                    </p>
                  </div>
                  <p className="shrink-0 font-medium sm:text-right">{formatAmount(asRecord(a))}</p>
                </div>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  <TypeBadge award={asRecord(a)} />
                  <DeadlineBadge award={asRecord(a)} />
                  {a.bond_years ? <BondBadge award={asRecord(a)} /> : null}
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}

      {limit < shown.length && (
        <div className="text-center">
          <button
            type="button"
            onClick={() => setLimit((l) => l + PAGE)}
            className="rounded-full border border-line px-5 py-2 text-sm font-medium hover:bg-surface-2"
          >
            Show {Math.min(PAGE, shown.length - limit)} more
          </button>
        </div>
      )}
    </div>
  );
}
