"use client";

// Loads a student's results in two steps: the rules-only ranking first (fast), then the AI step
// (Advisor notes and Coach plans, a few seconds). Either can fail on its own:
// - the AI step failing just leaves the rules ranking (status "off");
// - the rules step failing is only an error if the AI step fails too (it carries the same ranking).
// Responses are checked with `cleanResponse`, so a result whose award is missing can't crash the page.
import { useCallback, useEffect, useState } from "react";
import { api, coachStore } from "./api";
import type { CoachPlan, MatchResponse, StudentProfile } from "./types";

export type AiState = "loading" | "done" | "off";

/** The response with only results whose award record came with it, and the fields the page reads present. */
export function cleanResponse(d: MatchResponse): MatchResponse {
  const awards = d.awards && typeof d.awards === "object" ? d.awards : {};
  const results = (Array.isArray(d.results) ? d.results : []).filter((r) => r && awards[r.award_id]);
  const counts = d.counts ?? { checked: 0, likely_meets: 0, needs_info: 0, does_not_meet: 0, hidden: 0 };
  return { ...d, awards, results, counts: { ...counts, hidden: counts.hidden ?? 0, hidden_by_field: counts.hidden_by_field ?? {} } };
}

/** The Coach's plans for the AI-reviewed picks, saved for the award pages (cleared when there are none). */
function saveCoachPlans(d: MatchResponse) {
  const plans: Record<string, CoachPlan> = {};
  for (const r of d.ai?.used ? d.results : []) if (r.ai?.coach) plans[r.award_id] = r.ai.coach;
  if (Object.keys(plans).length) coachStore.save(plans);
  else coachStore.clear();
}

export function useMatch(profile: StudentProfile | null | undefined) {
  const [data, setData] = useState<MatchResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [aiState, setAiState] = useState<AiState>("loading");
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(() => setAttempt((n) => n + 1), []);

  useEffect(() => {
    if (!profile) return;
    let cancelled = false;
    let rulesFailed: string | null = null;
    let aiFailed = false;
    setError(null);
    setAiState("loading");

    const failIfBoth = () => {
      if (!cancelled && rulesFailed && aiFailed) setError(rulesFailed);
    };

    api
      .match(profile, { ai: false })
      .then((raw) => {
        if (cancelled) return;
        const d = cleanResponse(raw);
        setData((cur) => cur ?? d);
        // The built-in matcher has no AI step, so don't wait for one (unless it already answered).
        if (d.engine !== "backend") setAiState((s) => (s === "loading" ? "off" : s));
      })
      .catch((e: Error) => {
        rulesFailed = e.message;
        failIfBoth();
      });

    api
      .match(profile, { ai: true })
      .then((raw) => {
        if (cancelled) return;
        const d = cleanResponse(raw);
        if (d.ai?.used) setData(d);
        else setData((cur) => cur ?? d);
        setAiState(d.ai?.used ? "done" : "off");
        saveCoachPlans(d);
      })
      .catch(() => {
        if (cancelled) return;
        aiFailed = true;
        setAiState("off");
        failIfBoth();
      });

    return () => {
      cancelled = true;
    };
  }, [profile, attempt]);

  return { data, error, aiState, retry };
}
