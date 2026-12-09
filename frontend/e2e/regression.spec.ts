// Regression tests for the crashes and dead ends fixed in the 8 Dec hardening pass.
// Desktop only. Each test names the case it guards.
import { expect, test } from "@playwright/test";
import { CHAT_ENABLED } from "../lib/features";
import { DEMO_PROFILE, choose, expectResults, failOnPageErrors, seedStorage } from "./helpers";

test.describe("direct navigation and storage", () => {
  test("/results with no answers asks for them instead of crashing", async ({ page }) => {
    const noErrors = failOnPageErrors(page);
    await page.goto("/results");
    await expect(page.getByText(/No answers yet/)).toBeVisible();
    await page.getByRole("link", { name: "Check your eligibility" }).last().click();
    await expect(page).toHaveURL(/\/check/);
    noErrors();
  });

  test("corrupt saved answers are ignored", async ({ page }) => {
    const noErrors = failOnPageErrors(page);
    await seedStorage(page, { "scholaria.profile": "{not json", "scholaria.picks": "null", "scholaria.coach": "[1,2]" });
    await page.goto("/results");
    await expect(page.getByText(/No answers yet/)).toBeVisible();
    await page.goto("/check");
    await expect(page.getByRole("button", { name: "Show my matches" })).toBeEnabled();
    noErrors();
  });

  test("odd saved answers (negative income, household of 0, GPA 99, unknown uni) still give results", async ({ page }) => {
    const noErrors = failOnPageErrors(page);
    await seedStorage(page, {
      "scholaria.profile": JSON.stringify({ ...DEMO_PROFILE, university: "Harvard", monthly_household_income_sgd: -5, household_size: 0, gpa: 99, study_year: "two" }),
    });
    await page.goto("/results");
    await expectResults(page);
    await expect(page.getByText("Income not given")).toBeVisible();
    noErrors();
  });

  test("award page works with no saved answers and with junk Coach / picks data", async ({ page }) => {
    const noErrors = failOnPageErrors(page);
    await page.goto("/awards");
    const href = await page.locator('a[href^="/awards/"]').first().getAttribute("href");
    await seedStorage(page, { "scholaria.coach": '{"x":{"documents":"oops"}}', "scholaria.picks": '[{"id":5},"junk"]' });
    await page.goto(href!);
    await expect(page.getByRole("heading", { name: "Who can apply" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Documents to prepare" })).toBeVisible();
    noErrors();
  });
});

test.describe("unknown pages", () => {
  test("an unknown award id shows the not-found page", async ({ page }) => {
    const res = await page.goto("/awards/this-award-does-not-exist");
    expect(res?.status()).toBe(404);
    await expect(page.getByRole("heading", { name: /couldn.t find that page/ })).toBeVisible();
    await page.getByRole("link", { name: "Browse all awards" }).last().click();
    await expect(page).toHaveURL(/\/awards$/);
  });

  test("a malformed award URL doesn't give a server error", async ({ page }) => {
    const res = await page.goto("/awards/%E0%A4%A");
    expect(res?.status()).toBeLessThan(500);
  });

  test("repeated search params on /awards don't crash", async ({ page }) => {
    const noErrors = failOnPageErrors(page);
    await page.goto("/awards?q=bursary&q=grant");
    await expect(page.getByRole("heading", { name: /Browse scholarships/ })).toBeVisible();
    noErrors();
  });
});

test.describe("API failures", () => {
  test("results show a retry when matching fails, and recover", async ({ page }) => {
    await seedStorage(page, { "scholaria.profile": JSON.stringify(DEMO_PROFILE) });
    let fail = true;
    await page.route("**/api/match**", (route) => (fail ? route.fulfill({ status: 503, body: "down" }) : route.fallback()));
    await page.goto("/results");
    await expect(page.getByRole("alert").filter({ hasText: "We couldn't load your matches" })).toBeVisible();
    fail = false;
    await page.getByRole("button", { name: "Try again" }).click();
    await expectResults(page);
  });

  test("the AI step failing on its own leaves the rules ranking, without a spinner", async ({ page }) => {
    const noErrors = failOnPageErrors(page);
    await seedStorage(page, { "scholaria.profile": JSON.stringify(DEMO_PROFILE) });
    await page.route("**/api/match?ai=1", (route) => route.abort("failed"));
    await page.goto("/results");
    await expectResults(page);
    await expect(page.getByText("Personalising your top picks")).toHaveCount(0);
    noErrors();
  });

  test("a garbled match answer (results without their awards) doesn't crash the page", async ({ page }) => {
    const noErrors = failOnPageErrors(page);
    await seedStorage(page, { "scholaria.profile": JSON.stringify(DEMO_PROFILE) });
    await page.route("**/api/match**", (route) =>
      route.fulfill({
        json: { engine: "mock", pci_monthly_sgd: 900, results: [{ award_id: "ghost", status: "likely_meets", score: 1, reasons: [], missing: [] }], awards: {}, counts: {} },
      }),
    );
    await page.goto("/results");
    await expectResults(page);
    await expect(page.getByText(/No bursaries & grants match/)).toBeVisible();
    noErrors();
  });

  test("the API cleans junk bodies instead of failing", async ({ request }) => {
    expect((await request.post("/api/match?ai=0", { data: Buffer.from("{nope"), headers: { "content-type": "application/json" } })).status()).toBe(400);
    const r = await request.post("/api/match?ai=0", { data: { household_size: 0, monthly_household_income_sgd: -1, university: "MIT" } });
    expect(r.status()).toBe(200);
    expect((await r.json()).pci_monthly_sgd).toBeNull();
    expect((await request.get("/api/awards/nope")).status()).toBe(404);
  });
});

// The chat is a popup on every app page, shown only while it is switched on (lib/features.ts).
test("while the chat is off there is no launcher and /chat is a 404", async ({ page }) => {
  test.skip(CHAT_ENABLED, "the chat is switched on");
  expect((await page.goto("/chat"))?.status()).toBe(404);
  expect((await page.goto("/chat/embed"))?.status()).toBe(404);
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  await expect(page.locator(".chat-launch")).toBeHidden();
  for (const path of ["/check", "/awards", "/results"]) {
    await page.goto(path);
    await expect(page.locator('a[href="/chat"]')).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Ask Scholaria" })).toHaveCount(0);
  }
});

test.describe("chat popup", () => {
  test.skip(!CHAT_ENABLED, "the chat is hidden (lib/features.ts)");

  test("answers, ignores blank messages and shows a friendly error when the API fails", async ({ page }) => {
    const noErrors = failOnPageErrors(page);
    await page.goto("/awards");
    await page.getByRole("button", { name: "Ask Scholaria" }).click();
    const chat = page.getByRole("dialog", { name: "Ask Scholaria" });
    const box = chat.getByLabel("Your message");
    await expect(box).toBeFocused();
    await box.fill("   ");
    await expect(chat.getByRole("button", { name: "Send" })).toBeDisabled();

    await box.fill("I'm studying at SIT");
    await chat.getByRole("button", { name: "Send" }).click();
    await expect(chat.getByText(/What is your total monthly household income/)).toBeVisible();

    await page.route("**/api/chat", (route) => route.fulfill({ status: 500, body: "boom" }));
    await box.fill("Software Engineering");
    await box.press("Enter");
    await expect(chat.getByText(/Something went wrong on our side/)).toBeVisible();
    noErrors();
  });

  test("starts from the form's answers, keeps the conversation across pages and closes with Escape", async ({ page }) => {
    await seedStorage(page, { "scholaria.profile": JSON.stringify(DEMO_PROFILE) });
    await page.goto("/check");
    await page.getByRole("button", { name: "Ask Scholaria" }).click();
    const chat = page.getByRole("dialog", { name: "Ask Scholaria" });
    await expect(chat.getByText(/Using your form answers · SIT/)).toBeVisible();
    await chat.getByRole("button", { name: "Show me bursaries at SIT" }).click();
    // A reply arrives after the question (the greeting, the question, then the answer).
    await expect(chat.getByRole("log").locator("p").nth(2)).toBeVisible();

    await page.keyboard.press("Escape");
    await expect(chat).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Ask Scholaria" })).toBeFocused();

    await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Browse awards" }).click();
    await page.getByRole("button", { name: "Ask Scholaria" }).click();
    await expect(chat.getByText("Show me bursaries at SIT")).toBeVisible();
  });

  test("the landing page opens the same panel in a frame, and closes it", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Ask Scholaria" }).click();
    const frame = page.frameLocator("iframe.chat-frame");
    await expect(frame.getByRole("dialog", { name: "Ask Scholaria" })).toBeVisible();
    await expect(frame.getByLabel("Your message")).toBeFocused();
    await expect(frame.getByRole("navigation")).toHaveCount(0);
    await frame.getByRole("button", { name: "Close chat" }).click();
    await expect(page.locator("iframe.chat-frame")).toBeHidden();
    await expect(page.getByRole("button", { name: "Ask Scholaria" })).toBeFocused();
  });

  test("an old /chat link opens the popup over the checker", async ({ page }) => {
    await page.goto("/chat");
    await expect(page).toHaveURL(/\/check#ask$/);
    await expect(page.getByRole("dialog", { name: "Ask Scholaria" })).toBeVisible();
  });
});

test.describe("dropdowns", () => {
  test("every dropdown is the same component, and works by keyboard", async ({ page }) => {
    const noErrors = failOnPageErrors(page);
    await page.goto("/check");
    await expect(page.locator("select")).toHaveCount(0);
    // Keyboard: open, move, pick; typing a letter jumps to it.
    const uni = page.getByLabel("University", { exact: true });
    await uni.focus();
    await page.keyboard.press("ArrowDown");
    await expect(page.getByRole("listbox")).toBeVisible();
    await page.keyboard.press("End");
    await page.keyboard.press("Enter");
    await expect(uni).toHaveText("SUSS");
    await expect(page.getByRole("listbox")).toHaveCount(0);
    await page.keyboard.press("n");
    await expect(uni).toHaveText("NUS");
    // Escape closes without changing; a click outside closes too.
    await choose(page, "Citizenship", "International Student");
    await page.getByLabel(/^Nationality/).click();
    await page.keyboard.press("Escape");
    await expect(page.getByLabel(/^Nationality/)).toHaveText("Prefer not to say");
    await page.getByLabel(/^Gender/).click();
    await page.getByRole("heading", { name: "About you" }).click();
    await expect(page.getByRole("listbox")).toHaveCount(0);
    // The programme search uses the same list.
    await page.getByLabel("Programme").click();
    await expect(page.getByRole("option", { name: "My programme isn't listed / skip" })).toBeVisible();
    await page.goto("/awards");
    await expect(page.locator("select")).toHaveCount(0);
    await choose(page, "Sort by", "Sort: A to Z");
    noErrors();
  });
});
