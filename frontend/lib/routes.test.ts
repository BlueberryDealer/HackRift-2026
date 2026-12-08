// The Next.js API routes fall back to the built-in rules whenever the backend can't help:
// not configured, down, slow, erroring or answering with the wrong shape.
import { afterEach, describe, expect, it, vi } from "vitest";

const body = { university: "SIT", programme: "Software Engineering", study_year: 2, citizenship: "Singapore Citizen", monthly_household_income_sgd: 3600, household_size: 4 };

async function matchRoute(backend?: string) {
  vi.resetModules();
  if (backend) vi.stubEnv("BACKEND_URL", backend);
  return (await import("@/app/api/match/route")).POST;
}
const req = (b: unknown, ai = 0) =>
  new Request(`http://localhost/api/match?ai=${ai}`, { method: "POST", body: typeof b === "string" ? b : JSON.stringify(b) });

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("POST /api/match", () => {
  it("answers with the built-in matcher when no backend is set", async () => {
    const POST = await matchRoute();
    const j = await (await POST(req(body))).json();
    expect(j.engine).toBe("mock");
    expect(j.results.length).toBeGreaterThan(0);
  });

  it("rejects a body that isn't JSON, and cleans odd values instead of crashing", async () => {
    const POST = await matchRoute();
    expect((await POST(req("{nope"))).status).toBe(400);
    for (const odd of [null, [], 7, { household_size: 0, monthly_household_income_sgd: -1, gpa: 99, university: "MIT" }]) {
      const r = await POST(req(odd));
      expect(r.status).toBe(200);
      expect((await r.json()).pci_monthly_sgd).toBeNull();
    }
  });

  it.each([
    ["down", () => Promise.reject(new TypeError("fetch failed"))],
    ["slow", () => Promise.reject(new DOMException("timed out", "TimeoutError"))],
    ["erroring", () => Promise.resolve(new Response("boom", { status: 500 }))],
    ["sending the wrong shape", () => Promise.resolve(Response.json({ hello: "world" }))],
    ["sending HTML", () => Promise.resolve(new Response("<html>", { status: 200 }))],
  ])("falls back when the backend is %s", async (_name, impl) => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.stubGlobal("fetch", vi.fn(impl));
    const POST = await matchRoute("http://backend.test");
    const j = await (await POST(req(body, 1))).json();
    expect(j.engine).toBe("mock");
  });

  it("passes the backend's answer through, with the cleaned profile", async () => {
    const answer = { engine: "backend", results: [], awards: {}, counts: {} };
    const f = vi.fn().mockResolvedValue(Response.json(answer));
    vi.stubGlobal("fetch", f);
    const POST = await matchRoute("http://backend.test/");
    const j = await (await POST(req({ ...body, household_size: "lots" }, 1))).json();
    expect(j).toEqual(answer);
    expect(f.mock.calls[0][0]).toBe("http://backend.test/api/match?ai=true");
    expect(JSON.parse(f.mock.calls[0][1].body).household_size).toBeNull();
  });
});

describe("POST /api/chat", () => {
  async function chatRoute() {
    vi.resetModules();
    return (await import("@/app/api/chat/route")).POST;
  }
  const chat = (b: unknown) => new Request("http://localhost/api/chat", { method: "POST", body: JSON.stringify(b) });

  it("validates the message and survives a junk profile", async () => {
    const POST = await chatRoute();
    expect((await POST(chat({ message: "   " }))).status).toBe(400);
    expect((await POST(chat({ message: "x".repeat(1001) }))).status).toBe(400);
    expect((await POST(chat(null))).status).toBe(400);
    const r = await POST(chat({ message: "Find bursaries for me", profile: "garbage" }));
    expect(r.status).toBe(200);
    expect((await r.json()).reply).toMatch(/which university/);
  });
});
