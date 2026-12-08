import { defineConfig, devices } from "@playwright/test";

// End-to-end and regression tests (e2e/). Two modes, picked with E2E_MODE:
// - fallback (default): BACKEND_URL points at a closed port, so every API route has to fall back to
//   the built-in rules. This is "the backend is down" on every run.
// - backend: also starts the FastAPI backend with the offline AI stand-ins (AI_PROVIDER=fake,
//   GUARDRAIL=fake), so the Advisor and Coach paths run without API keys.
// Build first (`npm run build`); the tests run against `next start`, like production.
// Locally, without Playwright's own browser, set PW_CHROMIUM_PATH to an installed Chrome.
const MODE = process.env.E2E_MODE === "backend" ? "backend" : "fallback";
const WEB_PORT = Number(process.env.E2E_WEB_PORT ?? 3100);
const API_PORT = Number(process.env.E2E_API_PORT ?? 8100);
const PYTHON = process.env.PYTHON ?? "python";

export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 2 : undefined,
  timeout: 45_000,
  expect: { timeout: 15_000 },
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : [["list"], ["html", { open: "never" }]],
  metadata: { mode: MODE },
  use: {
    baseURL: `http://127.0.0.1:${WEB_PORT}`,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    launchOptions: process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : {},
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "mobile", use: { ...devices["Pixel 7"] }, testMatch: /core\.spec\.ts/ },
  ],
  webServer: [
    ...(MODE === "backend"
      ? [
          {
            command: `${PYTHON} -m uvicorn scholaria.api:app --app-dir backend --host 127.0.0.1 --port ${API_PORT}`,
            cwd: "..",
            url: `http://127.0.0.1:${API_PORT}/health`,
            reuseExistingServer: !process.env.CI,
            timeout: 60_000,
            env: { AI_PROVIDER: "fake", GUARDRAIL: "fake", AI_ENABLED: "1", ANTHROPIC_API_KEY: "", TYPESAFE_API_KEY: "" },
          },
        ]
      : []),
    {
      command: `npm run start -- --hostname 127.0.0.1 --port ${WEB_PORT}`,
      url: `http://127.0.0.1:${WEB_PORT}/check`,
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
      env: { BACKEND_URL: MODE === "backend" ? `http://127.0.0.1:${API_PORT}` : "http://127.0.0.1:9" },
    },
  ],
});
