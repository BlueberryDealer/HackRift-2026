import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api, ApiError, cleanChatResponse, coachStore, picksStore, profileStore, toCoachPlan } from "./api";
import { cleanResponse } from "./useMatch";
import type { ChatResponse, MatchResponse, StudentProfile } from "./types";

class MemoryStorage {
  data = new Map<string, string>();
  getItem(k: string) {
    return this.data.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.data.set(k, v);
  }
  removeItem(k: string) {
    this.data.delete(k);
  }
}

let store: MemoryStorage;
beforeEach(() => {
  store = new MemoryStorage();
  vi.stubGlobal("window", { sessionStorage: store });
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe("tab storage", () => {
  it("works when sessionStorage is missing or throws", () => {
    vi.stubGlobal("window", undefined);
    expect(profileStore.load()).toBeNull();
    expect(picksStore.load()).toEqual([]);
    vi.stubGlobal("window", {
      get sessionStorage(): Storage {
        throw new DOMException("blocked", "SecurityError");
      },
    });
    expect(() => profileStore.save({ university: "SIT" } as StudentProfile)).not.toThrow();
    expect(profileStore.load()).toBeNull();
    expect(coachStore.get("x")).toBeNull();
  });

  it("ignores corrupt or wrong-shaped saved data", () => {
    store.setItem("scholaria.profile", "{not json");
    expect(profileStore.load()).toBeNull();
    store.setItem("scholaria.profile", "5");
    expect(profileStore.load()).toBeNull();
    store.setItem("scholaria.profile", JSON.stringify({ university: "SIT", household_size: 0, monthly_household_income_sgd: -5 }));
    expect(profileStore.load()).toMatchObject({ university: "SIT", household_size: null, monthly_household_income_sgd: null });
    store.setItem("scholaria.picks", "null");
    expect(picksStore.load()).toEqual([]);
    store.setItem("scholaria.picks", JSON.stringify([{ id: "a", name: "A", type: "grant" }, { nope: 1 }, "x"]));
    expect(picksStore.load()).toEqual([{ id: "a", name: "A", type: "grant", stacking: null }]);
    store.setItem("scholaria.coach", JSON.stringify({ a: { documents: "x", next_step: 3 }, b: { documents: ["NRIC", 4], next_step: "Apply" } }));
    expect(coachStore.get("a")).toBeNull();
    expect(coachStore.get("b")).toEqual({ documents: ["NRIC"], essay_tips: [], next_step: "Apply" });
    expect(toCoachPlan(null)).toBeNull();
  });

  it("saves the profile cleaned", () => {
    profileStore.save({ university: "SIT", gpa: 9 } as unknown as StudentProfile);
    expect(JSON.parse(store.getItem("scholaria.profile")!)).toMatchObject({ university: "SIT", gpa: null });
  });
});

describe("api calls", () => {
  const p = { university: "SIT" } as StudentProfile;

  it("turns network failures, timeouts and HTTP errors into friendly ApiErrors", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("fetch failed")));
    await expect(api.match(p)).rejects.toThrow(/Can't reach Scholaria/);
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new DOMException("t", "TimeoutError")));
    await expect(api.match(p)).rejects.toThrow(/longer than usual/);
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("oops", { status: 502 })));
    await expect(api.match(p)).rejects.toMatchObject({ name: "ApiError", status: 502 });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("<html>", { status: 200 })));
    await expect(api.options()).rejects.toBeInstanceOf(ApiError);
  });

  it("sends a cleaned profile", async () => {
    const f = vi.fn().mockResolvedValue(Response.json({ results: [], awards: {}, counts: {} }));
    vi.stubGlobal("fetch", f);
    await api.match({ university: "SIT", household_size: -1 } as StudentProfile, { ai: true });
    const [url, init] = f.mock.calls[0];
    expect(url).toBe("/api/match?ai=1");
    expect(JSON.parse(init.body)).toMatchObject({ university: "SIT", household_size: null });
  });
});

describe("response cleaning", () => {
  it("drops results whose award is missing", () => {
    const d = cleanResponse({ results: [{ award_id: "a" }, { award_id: "gone" }], awards: { a: { id: "a" } } } as unknown as MatchResponse);
    expect(d.results.map((r) => r.award_id)).toEqual(["a"]);
    expect(d.counts.hidden).toBe(0);
    expect(cleanResponse({} as MatchResponse).results).toEqual([]);
  });

  it("fills in a chat answer's missing fields", () => {
    const r = cleanChatResponse({ schemes: [{ id: "a", name: "A", status: "weird" }, { id: 1 }] } as unknown as ChatResponse);
    expect(r.reply).toMatch(/didn't catch/);
    expect(r.schemes).toEqual([
      { id: "a", name: "A", status: "does_not_meet", reasons: [], missing: [], required_documents: [], source_url: null, application_url: null },
    ]);
    expect(r.suggestions).toEqual([]);
  });
});
