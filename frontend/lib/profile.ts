// Profile sanitising: the one place that turns whatever reached us (the form, sessionStorage, a request
// body) into a safe StudentProfile. Mirror of backend/scholaria/profile.py: both sides must agree,
// because the frontend matcher stands in when the backend is down (test_parity checks it with
// backend/tests/fixtures/parity_odd_profiles.json).
//
// An answer that is missing, blank, the wrong type or out of range becomes null ("you didn't say").
// It never throws, and never invents an answer, so an odd value can't make an award look eligible.
import {
  CITIZENSHIPS,
  GENDERS,
  UNIVERSITIES,
  type Citizenship,
  type Gender,
  type Nationality,
  type StudentProfile,
  type University,
} from "./types";

export const LIMITS = {
  incomeSgd: 10_000_000, // a month; anything above is a typo
  household: 50,
  studyYear: 6,
  gpaScale: 10,
  text: 200, // programme, nationality, housing, race, cluster
  highlights: 1000,
} as const;

const NUMERIC = /^-?\d+(\.\d+)?$/;

/** A finite number, or a plain numeric string ("3600", "4.2"). Booleans are not numbers. */
export function toNumber(v: unknown): number | null {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v === "string" && NUMERIC.test(v.trim())) return Number(v.trim());
  return null;
}

const intIn = (v: unknown, lo: number, hi: number): number | null => {
  const n = toNumber(v);
  return n == null || !Number.isInteger(n) || n < lo || n > hi ? null : n;
};

const text = (v: unknown, limit: number = LIMITS.text): string | null => {
  if (typeof v !== "string") return null;
  const t = v.trim();
  return t ? t.slice(0, limit) : null;
};

const choice = <T extends string>(v: unknown, options: readonly T[]): T | null => {
  const t = text(v);
  return t != null && (options as readonly string[]).includes(t) ? (t as T) : null;
};

const bool = (v: unknown): boolean | null => (typeof v === "boolean" ? v : null);

/** SMU grades on 4.0; the other universities on 5.0 (same as gpaScale in ranking.ts). */
export const defaultGpaScale = (university: string | null): number => (university === "SMU" ? 4 : 5);

/** Every StudentProfile field, each either a valid value or null. */
export function sanitiseProfile(raw: unknown): StudentProfile {
  const r = (raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {}) as Record<string, unknown>;
  const university = choice<University>(r.university, UNIVERSITIES);

  let income = toNumber(r.monthly_household_income_sgd);
  if (income != null && (income < 0 || income > LIMITS.incomeSgd)) income = null;

  let scale = toNumber(r.gpa_scale);
  if (scale != null && (scale <= 0 || scale > LIMITS.gpaScale)) scale = null;
  let gpa = toNumber(r.gpa);
  if (gpa != null && (gpa < 0 || gpa > (scale ?? defaultGpaScale(university)))) gpa = null; // above its scale: unreadable

  return {
    university,
    programme: text(r.programme),
    study_year: intIn(r.study_year, 1, LIMITS.studyYear),
    citizenship: choice<Citizenship>(r.citizenship, CITIZENSHIPS),
    nationality: text(r.nationality) as Nationality | null,
    enrolment_status: choice(r.enrolment_status, ["full-time", "part-time"] as const),
    monthly_household_income_sgd: income,
    household_size: intIn(r.household_size, 1, LIMITS.household),
    first_degree: bool(r.first_degree),
    housing_type: text(r.housing_type),
    race: text(r.race),
    gender: choice<Gender>(r.gender, GENDERS),
    course_cluster: text(r.course_cluster),
    gpa,
    gpa_scale: scale,
    highlights: text(r.highlights, LIMITS.highlights),
  };
}
